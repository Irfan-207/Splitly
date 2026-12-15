import { useEffect, useMemo, useState, type Dispatch, type SetStateAction, type FormEvent } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { jsPDF } from 'jspdf'
import { t, type Language } from './i18n'
import {
  ArrowDownLeft, ArrowUpRight, Bell, ChevronLeft, ChevronRight, CircleDollarSign,
  Home, Plus, ReceiptText, Search, Settings, Users, UserRound,
  WalletCards, X, Utensils, Plane, ShoppingBag, Moon, Sun,
  LogOut, Landmark, MessageCircle, UserPlus, Send, Check, Clock3,
  Download, Share2, FileText
} from 'lucide-react'

type Person = { id: string; name: string; username:string; initials: string; color: string }
type Expense = { id:string; title:string; amount:number; paidBy:string; date:string; groupId:string; category:string; participants:string[] }
type Group = { id:string; name:string; icon:string; category:string; memberIds:string[] }
type Settlement = { id:string; from:string; to:string; amount:number; method:string; date:string }
type ChatMessage = { id:string; groupId:string; senderId:string; text:string; sentAt:string }
type FriendRequest = { id:string; personId:string; direction:'incoming'|'outgoing'; status:'pending'|'accepted'|'rejected' }
type AppNotification = { id:string; month:string; title:string; message:string; read:boolean; createdAt:string }

const PEOPLE: Person[] = [
  { id:'me', name:'Irfan', username:'irfan', initials:'IR', color:'#dcecdf' },
  { id:'maya', name:'Maya', username:'maya.k', initials:'MA', color:'#eadcf1' },
  { id:'arif', name:'Arif', username:'arif.bd', initials:'AR', color:'#f6dfcd' },
  { id:'nabila', name:'Nabila', username:'nabila', initials:'NA', color:'#d4e6f3' },
  { id:'sami', name:'Sami Rahman', username:'sami.rahman', initials:'SR', color:'#dfe8f6' },
]

const seedGroups: Group[] = [
  { id:'trip', name:'Dhaka Trip', icon:'✈️', category:'Trip', memberIds:['me','maya','arif','nabila'] },
  { id:'home', name:'Apartment 4B', icon:'🏠', category:'Home', memberIds:['me','maya','arif'] },
  { id:'lunch', name:'Office Lunch', icon:'🍱', category:'Other', memberIds:['me','nabila','maya'] },
]

const seedExpenses: Expense[] = [
  { id:'1', title:'Dinner at Kacchi Bhai', amount:480000, paidBy:'me', date:'2026-12-14', groupId:'trip', category:'Food', participants:['me','maya','arif','nabila'] },
  { id:'2', title:'Train tickets', amount:240000, paidBy:'maya', date:'2026-12-13', groupId:'trip', category:'Travel', participants:['me','maya','arif','nabila'] },
  { id:'3', title:'Monthly groceries', amount:325000, paidBy:'arif', date:'2026-12-12', groupId:'home', category:'Groceries', participants:['me','maya','arif'] },
  { id:'4', title:'Electricity bill', amount:185000, paidBy:'me', date:'2026-12-10', groupId:'home', category:'Bills', participants:['me','maya','arif'] },
]

const toBanglaNumber=(value:string|number)=>String(value).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[Number(d)])
const banglaMonths=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর']
const banglaWeekdays=['রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার','শনিবার']

const fmt = (paisa:number) => {
  let storedLanguage=''
  try { storedLanguage=JSON.parse(localStorage.getItem('splitwise-language')||'""') } catch {}
  const bangla = document.documentElement.lang === 'bn' || storedLanguage === 'bn'
  if (bangla) {
    const [whole, decimal] = (paisa/100).toFixed(2).split('.')
    return `৳ ${toBanglaNumber(whole)}.${toBanglaNumber(decimal)}`
  }
  return new Intl.NumberFormat('en-BD', { style:'currency', currency:'BDT', maximumFractionDigits:2 }).format(paisa/100).replace('BDT', '৳')
}
const personName = (id:string) => PEOPLE.find(p=>p.id===id)?.name ?? 'Unknown'

function usePersistent<T>(key:string, initial:T) {
  const [value,setValue] = useState<T>(() => {
    try { const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) : initial } catch { return initial }
  })
  useEffect(()=>localStorage.setItem(key,JSON.stringify(value)),[key,value])
  return [value,setValue] as const
}

function calculateBalances(expenses:Expense[], settlements:Settlement[], groupId?:string) {
  const balances = new Map<string,number>()
  PEOPLE.forEach(p=>balances.set(p.id,0))
  expenses.filter(e=>!groupId||e.groupId===groupId).forEach(e=>{
    if (!e.participants.length) return
    const total=Math.abs(e.amount)
    const base=Math.floor(total/e.participants.length)
    let remainder=total-base*e.participants.length
    balances.set(e.paidBy,(balances.get(e.paidBy)||0)+total)
    e.participants.forEach(id=>{
      const extra=remainder>0?1:0
      remainder-=extra
      balances.set(id,(balances.get(id)||0)-base-extra)
    })
  })
  settlements.filter(s=>!groupId||expenses.some(e=>e.groupId===groupId&& (e.participants.includes(s.from)||e.participants.includes(s.to)))).forEach(s=>{
    const amount=Math.abs(s.amount)
    balances.set(s.from,(balances.get(s.from)||0)+amount)
    balances.set(s.to,(balances.get(s.to)||0)-amount)
  })
  return balances
}

function simplifyDebts(balances:Map<string,number>) {
  const debtors: [string,number][]=[]; const creditors:[string,number][]=[]
  balances.forEach((amount,id)=>{ if(amount<0) debtors.push([id,-amount]); if(amount>0) creditors.push([id,amount]) })
  const result:{from:string,to:string,amount:number}[]=[]
  let i=0,j=0
  while(i<debtors.length&&j<creditors.length){
    const amount=Math.min(debtors[i][1],creditors[j][1])
    result.push({ from:debtors[i][0], to:creditors[j][0], amount })
    debtors[i][1]-=amount; creditors[j][1]-=amount
    if(debtors[i][1]===0)i++; if(creditors[j][1]===0)j++
  }
  return result
}

function Avatar({person,size=40}:{person:Person,size?:number}) {
  return <div className="avatar" style={{width:size,height:size,background:person.color}}>{person.initials}</div>
}

function Shell() {
  const [expenses,setExpenses]=usePersistent<Expense[]>('splitwise-expenses',seedExpenses)
  const [groups,setGroups]=usePersistent<Group[]>('splitwise-groups',seedGroups)
  const [settlements,setSettlements]=usePersistent<Settlement[]>('splitwise-settlements',[])
  const [isAuthenticated,setIsAuthenticated]=usePersistent<boolean>('splitwise-authenticated',true)
  const [chatMessages,setChatMessages]=usePersistent<ChatMessage[]>('splitwise-group-chat',[])
  const [friendRequests,setFriendRequests]=usePersistent<FriendRequest[]>('splitwise-friend-requests',[])
  const [friends,setFriends]=usePersistent<string[]>('splitwise-friends',['maya','arif','nabila'])
  const [notifications,setNotifications]=usePersistent<AppNotification[]>('splitwise-notifications',[])
  const [selectedGroupId,setSelectedGroupId]=useState('')
  const [dark,setDark]=useState(false)
  const [language,setLanguage]=usePersistent<Language>('splitwise-language','en')
  const [sheet,setSheet]=useState<'expense'|'group'|'settle'|'members'|'chat'|'statement'|'expense-summary'|'notifications'|'activity'|'friends'|null>(null)
  const [statementMonth,setStatementMonth]=useState(()=>new Date().toISOString().slice(0,7))
  const [toast,setToast]=useState('')
  const [undoAction,setUndoAction]=useState<(()=>void)|null>(null)
  const navigate=useNavigate()
  const location=useLocation()

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = 'ltr'
  }, [language])

  useEffect(()=>{
    const now=new Date()
    const isMonthEnd=now.getDate()===new Date(now.getFullYear(),now.getMonth()+1,0).getDate()
    const month=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`
    if(!isMonthEnd||notifications.some(notification=>notification.month===month))return
    const notification:AppNotification={
      id:crypto.randomUUID(),
      month,
      title:language==='bn'?'মাসিক বিবরণী প্রস্তুত':'Monthly statement ready',
      message:language==='bn'?'এই মাসের খরচের পূর্ণ বিবরণী দেখতে পারেন':'View your monthly expense insights and financial statement',
      read:false,
      createdAt:now.toISOString(),
    }
    setNotifications(previous=>[notification,...previous])
    if('Notification' in window&&Notification.permission==='granted'){
      new Notification(notification.title,{body:notification.message})
    }
  },[language,notifications,setNotifications])

  useEffect(()=>{
    setExpenses(previous=>{
      let changed=false
      const sanitized=previous.map(expense=>{
        if(expense.amount<0){changed=true;return {...expense,amount:Math.abs(expense.amount)}}
        return expense
      })
      return changed?sanitized:previous
    })
    setSettlements(previous=>{
      let changed=false
      const sanitized=previous.map(settlement=>{
        if(settlement.amount<0){changed=true;return {...settlement,amount:Math.abs(settlement.amount)}}
        return settlement
      })
      return changed?sanitized:previous
    })
  },[setExpenses,setSettlements])

  const notify=(message:string,undo?:()=>void)=>{
    setToast(message)
    setUndoAction(()=>undo||null)
    window.setTimeout(()=>{setToast('');setUndoAction(null)},4000)
  }

  const unreadNotifications=notifications.filter(notification=>!notification.read).length
  const context={expenses,setExpenses,groups,setGroups,settlements,setSettlements,setSheet,notify,language,setLanguage,chatMessages,setChatMessages,friendRequests,setFriendRequests,friends,setFriends,selectedGroupId,setSelectedGroupId,statementMonth,setStatementMonth,notifications,setNotifications}

  if (!isAuthenticated) {
    return <AuthPage
      language={language}
      setLanguage={setLanguage}
      onLogin={()=>{setIsAuthenticated(true);notify(language==='bn'?'সফলভাবে লগ ইন হয়েছে':'Signed in successfully');navigate('/')}}
    />
  }

  return (
    <div className={dark?'dark':''}>
      <div className="app-shell">
        <main className="content">
          <header className="topbar app-topbar">
            <div className="brand"><div className="brand-mark"><CircleDollarSign size={20}/></div><span>Splitly</span></div>
            <nav className="desktop-main-nav">
              <NavLink to="/" end className={({isActive})=>'desktop-nav-item '+(isActive?'active':'')}><Home size={17}/><span>{t(language,'home')}</span></NavLink>
              <NavLink to="/groups" className={({isActive})=>'desktop-nav-item '+(isActive?'active':'')}><Users size={17}/><span>{t(language,'groups')}</span></NavLink>
              <button type="button" className="desktop-nav-item" onClick={()=>setSheet('activity')}><ReceiptText size={17}/><span>{t(language,'activity')}</span></button>
              <button type="button" className="desktop-nav-item" onClick={()=>setSheet('friends')}><UserRound size={17}/><span>{t(language,'friends')}</span></button>
            </nav>
            <div className="mobile-top-actions">
              <button className="icon-button" onClick={()=>setSheet('expense-summary')} aria-label={language==='bn'?'খরচের সারাংশ':'Expenses'}><ReceiptText size={19}/></button>
              <button className="icon-button" onClick={()=>setSheet('statement')} aria-label={language==='bn'?'বিবরণী':'Statement'}><FileText size={19}/></button>
              <button className="icon-button notification-button" onClick={()=>setSheet('notifications')} aria-label={language==='bn'?'বিজ্ঞপ্তি':'Notifications'}><Bell size={19}/>{unreadNotifications>0&&<span className="notification-badge">{unreadNotifications}</span>}</button>
            </div>
            <div className="desktop-top-actions">
              <button className="icon-button notification-button" onClick={()=>setSheet('notifications')} aria-label={language==='bn'?'বিজ্ঞপ্তি':'Notifications'}><Bell size={18}/>{unreadNotifications>0&&<span className="notification-badge">{unreadNotifications}</span>}</button>
              <button className="desktop-control desktop-text-control" onClick={()=>setSheet('expense-summary')} title={language==='bn'?'খরচের সারাংশ':'Expense summary'}>
                <ReceiptText size={16}/><span>{language==='bn'?'খরচ':'Expenses'}</span>
              </button>
              <button className="desktop-control desktop-text-control" onClick={()=>setSheet('statement')} title={language==='bn'?'মাসিক বিবরণী':'Monthly statement'}>
                <FileText size={16}/><span>{language==='bn'?'বিবরণী':'Statement'}</span>
              </button>
              <button className="desktop-control" onClick={()=>setLanguage(language==='en'?'bn':'en')} title={language==='bn'?'English':'বাংলা'}>
                {language==='bn'?'BN':'EN'}
              </button>
              <button className="icon-button" onClick={()=>setDark(v=>!v)} aria-label={language==='bn'?'থিম পরিবর্তন':'Change theme'}>
                {dark?<Sun size={18}/>:<Moon size={18}/>}
              </button>
              <button className="desktop-add-button" onClick={()=>setSheet('expense')}><Plus size={18}/><span>{t(language,'addExpense')}</span></button>
              <button className="desktop-profile" onClick={()=>navigate('/profile')}>
                <Avatar person={PEOPLE[0]} size={36}/>
                <span>{language==='bn'?'প্রোফাইল':'Profile'}</span>
              </button>
            </div>
          </header>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              className="route-page"
              initial={{opacity:0,y:8}}
              animate={{opacity:1,y:0}}
              exit={{opacity:0,y:-5}}
              transition={{duration:.22,ease:'easeOut'}}
            >
              <Routes location={location}>
                <Route path="/" element={<HomePage {...context}/>}/>
                <Route path="/groups" element={<GroupsPage {...context}/>}/>
                <Route path="/groups/:id" element={<GroupDetail {...context}/>}/>
                <Route path="/activity" element={<ActivityPage {...context}/>}/>
                <Route path="/friends" element={<FriendsPage {...context}/>}/>
                <Route path="/profile" element={<ProfilePage dark={dark} setDark={setDark} language={language} setLanguage={setLanguage} onLogout={()=>{setIsAuthenticated(false);navigate('/')}}/>}/>
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <nav className="bottom-nav">
        <NavLink to="/" end className={({isActive})=>'nav-item '+(isActive?'active':'')}><Home size={21}/><span>{t(language,'home')}</span></NavLink>
        <NavLink to="/groups" className={({isActive})=>'nav-item '+(isActive?'active':'')}><Users size={21}/><span>{t(language,'groups')}</span></NavLink>
        <button type="button" className="nav-item" onClick={()=>setSheet('activity')}><ReceiptText size={21}/><span>{t(language,'activity')}</span></button>
        <button type="button" className="nav-item" onClick={()=>setSheet('friends')}><UserRound size={21}/><span>{t(language,'friends')}</span></button>
        <NavLink to="/profile" className={({isActive})=>'nav-item '+(isActive?'active':'')}><Settings size={21}/><span>{t(language,'profile')}</span></NavLink>
      </nav>
      <button className="fab" aria-label={t(language,'addExpense')} onClick={()=>setSheet('expense')}><Plus size={26}/></button>
      {sheet==='expense'&&<ExpenseSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='group'&&<GroupSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='settle'&&<SettlementSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='members'&&<MembersSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='chat'&&<GroupChatSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='statement'&&<MonthlyStatementSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='expense-summary'&&<ExpenseSummarySheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='notifications'&&<NotificationsSheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='activity'&&<ActivitySheet {...context} close={()=>setSheet(null)}/>}
      {sheet==='friends'&&<FriendsSheet {...context} close={()=>setSheet(null)}/>}
      {toast&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} className="toast">
        <span>{toast}</span>
        {undoAction&&<button type="button" onClick={()=>{undoAction();setToast('');setUndoAction(null)}}>{language==='bn'?'পূর্বাবস্থা':'Undo'}</button>}
      </motion.div>}
    </div>
  )
}

type AppContext = {
  expenses:Expense[]; setExpenses:Dispatch<SetStateAction<Expense[]>>
  groups:Group[]; setGroups:Dispatch<SetStateAction<Group[]>>
  settlements:Settlement[]; setSettlements:Dispatch<SetStateAction<Settlement[]>>
  setSheet:(v:'expense'|'group'|'settle'|'members'|'chat'|'statement'|'expense-summary'|'notifications'|'activity'|'friends'|null)=>void
  notify:(m:string,undo?:()=>void)=>void; language:Language; setLanguage:Dispatch<SetStateAction<Language>>
  chatMessages:ChatMessage[]; setChatMessages:Dispatch<SetStateAction<ChatMessage[]>>
  friendRequests:FriendRequest[]; setFriendRequests:Dispatch<SetStateAction<FriendRequest[]>>
  friends:string[]; setFriends:Dispatch<SetStateAction<string[]>>
  selectedGroupId:string; setSelectedGroupId:Dispatch<SetStateAction<string>>
  statementMonth:string; setStatementMonth:Dispatch<SetStateAction<string>>
  notifications:AppNotification[]; setNotifications:Dispatch<SetStateAction<AppNotification[]>>
}

function HomePage(ctx:AppContext) {
  const navigate=useNavigate()
  const [monthOffset,setMonthOffset]=useState(0)
  const now=new Date()
  const balances=useMemo(()=>calculateBalances(ctx.expenses,ctx.settlements),[ctx.expenses,ctx.settlements])
  const me=balances.get('me')||0
  const owed=[...balances].filter(([,v])=>v>0).reduce((sum,[,v])=>sum+v,0)-me>0?([...balances].filter(([,v])=>v>0).reduce((sum,[,v])=>sum+v,0)-me):0
  const meBalance=balances.get('me')||0
  const owe=meBalance<0?Math.abs(meBalance):0
  const selectedMonth=new Date(now.getFullYear(),now.getMonth()+monthOffset,1)
  const previousMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()-1,1)
  const monthKey=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`
  useEffect(()=>{ctx.setStatementMonth(monthKey(selectedMonth))},[monthOffset])
  const selectedKey=monthKey(selectedMonth)
  const previousKey=monthKey(previousMonth)
  const monthExpenses=ctx.expenses.filter(e=>e.date.slice(0,7)===selectedKey)
  const previousExpenses=ctx.expenses.filter(e=>e.date.slice(0,7)===previousKey)
  const monthlyTotal=monthExpenses.reduce((sum,e)=>sum+Math.abs(e.amount),0)
  const previousTotal=previousExpenses.reduce((sum,e)=>sum+Math.abs(e.amount),0)
  const averageSpending=monthlyTotal/Math.max(monthExpenses.length,1)
  const comparison=previousTotal===0?null:((monthlyTotal-previousTotal)/previousTotal)*100
  const daysInMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+1,0).getDate()
  const chart=Array.from({length:daysInMonth},(_,index)=>{
    const day=index+1
    const dateKey=`${selectedKey}-${String(day).padStart(2,'0')}`
    const amount=monthExpenses.filter(e=>e.date===dateKey).reduce((sum,e)=>sum+Math.abs(e.amount),0)
    return {day,amount}
  })
  const categoryTotals=['Food','Travel','Groceries','Bills'].map(category=>({
    category,
    amount:monthExpenses.filter(e=>e.category===category).reduce((sum,e)=>sum+Math.abs(e.amount),0),
  })).sort((a,b)=>b.amount-a.amount)
  const largestExpense=monthExpenses.slice().sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount))[0]
  const dateLabel=ctx.language==='bn'
    ? `${banglaWeekdays[now.getDay()]}, ${toBanglaNumber(now.getDate())} ${banglaMonths[now.getMonth()]}`
    : new Intl.DateTimeFormat('en-BD',{weekday:'long',day:'numeric',month:'long'}).format(now)
  return <div className="page">
    <p className="eyebrow">{dateLabel}</p><h1 className="page-title">{t(ctx.language,'goodMorning')}</h1>
    <div className="dashboard-grid">
      <div>
        <div className="balance-card">
          <div className="balance-art" aria-hidden="true"><span className="balance-orb balance-orb-one"/><span className="balance-orb balance-orb-two"/><WalletCards className="balance-illustration" size={72}/></div>
          <div className="label">{t(ctx.language,'netBalance')}</div><div className="net">{fmt(me)}</div>
          <div className="balance-row"><div><span className="label">{t(ctx.language,'owed')}</span><strong className="positive">{fmt(owed)}</strong></div><div><span className="label">{t(ctx.language,'owe')}</span><strong className="negative">{fmt(owe)}</strong></div></div>
        </div>
        <div className="budget-summary-card card">
          <div><span>{ctx.language==='bn'?'মোট খরচ':'Total spending'}</span><strong>{fmt(monthlyTotal)}</strong></div>
          <div><span>{ctx.language==='bn'?'সর্বোচ্চ খরচ':'Largest expense'}</span><strong>{largestExpense?fmt(Math.abs(largestExpense.amount)):'-'}</strong></div>
          <div><span>{ctx.language==='bn'?'গড় খরচ':'Average expense'}</span><strong>{fmt(Math.round(monthlyTotal/Math.max(ctx.expenses.length,1)))}</strong></div>
        </div>
        <div className="section-head"><h2>{t(ctx.language,'quickActions')}</h2></div>
        <div className="quick-grid">
          <button className="quick-action" onClick={()=>ctx.setSheet('expense')}><span className="quick-icon"><Plus size={20}/></span>{t(ctx.language,'addExpense')}</button>
          <button className="quick-action" onClick={()=>ctx.setSheet('group')}><span className="quick-icon"><Users size={20}/></span>{t(ctx.language,'createGroup')}</button>
          <button className="quick-action" onClick={()=>ctx.setSheet('settle')}><span className="quick-icon"><WalletCards size={20}/></span>{t(ctx.language,'settleUp')}</button>
          <button className="quick-action" onClick={()=>navigate('/friends')}><span className="quick-icon"><UserRound size={20}/></span>{t(ctx.language,'addFriend')}</button>
        </div>
        <div className="section-head"><h2>{t(ctx.language,'recentActivity')}</h2><button className="section-link" onClick={()=>navigate('/activity')}>{t(ctx.language,'seeAll')}</button></div>
        <div className="card list-card">{ctx.expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4).map(e=>{
          return <button className="list-row" key={e.id} onClick={()=>navigate('/activity')}>
            <span className="icon-box">{categoryIcon(e.category)}</span><span className="row-main"><strong>{translateContent(ctx.language,e.title)}</strong><span>{translateContent(ctx.language,ctx.groups.find(g=>g.id===e.groupId)?.name||'')} · {formatDate(e.date)}</span></span>
            <span className="row-amount">{fmt(e.amount)}<span className={e.paidBy==='me'?'positive':'negative'}>{e.paidBy==='me'?t(ctx.language,'youPaid'):t(ctx.language,'youBorrowed')}</span></span>
          </button>
        })}</div>
      </div>
      <div>
        <div className="card spending-card">
          <div className="spending-card-header">
            <h2>{t(ctx.language,'monthlySpending')}</h2>
            <div className="month-selector">
              <button type="button" onClick={()=>setMonthOffset(v=>v-1)} aria-label="Previous month"><ChevronLeft size={16}/></button>
              <span>{ctx.language==='bn'
                ? `${banglaMonths[selectedMonth.getMonth()]} ${toBanglaNumber(selectedMonth.getFullYear())}`
                : new Intl.DateTimeFormat('en-BD',{month:'short',year:'numeric'}).format(selectedMonth)}</span>
              <button type="button" onClick={()=>setMonthOffset(v=>Math.min(v+1,0))} disabled={monthOffset>=0} aria-label="Next month"><ChevronRight size={16}/></button>
            </div>
          </div>
          <div className="spending-summary">
            <div className="spending-stat-primary"><span>{ctx.language==='bn'?'মোট খরচ':'Total spent'}</span><strong>{fmt(monthlyTotal)}</strong></div>
            <div className="spending-stat-secondary"><span>{ctx.language==='bn'?'গড় খরচ':'Average spending'}</span><strong>{fmt(Math.round(averageSpending))}</strong></div>
          </div>
          {comparison!==null&&<div className={'month-comparison '+(comparison<=0?'down':'up')}>
            {comparison<=0?<ArrowDownLeft size={14}/>:<ArrowUpRight size={14}/>}
            <strong>{Math.abs(comparison).toFixed(1)}%</strong>
            <span>{comparison<=0?(ctx.language==='bn'?'গত মাসের চেয়ে কম':'less than last month'):(ctx.language==='bn'?'গত মাসের চেয়ে বেশি':'more than last month')}</span>
          </div>}
          {comparison===null&&<div className="month-comparison"><span>{ctx.language==='bn'?'গত মাসের ডেটা নেই':'No previous month data'}</span></div>}
          <div className="spending-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{top:8,right:4,bottom:0,left:-18}}>
                <defs><linearGradient id="sp" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#15966d" stopOpacity={.30}/><stop offset="95%" stopColor="#15966d" stopOpacity={0}/></linearGradient></defs>
                <CartesianGrid stroke="#edf1ee" strokeDasharray="3 5" vertical={false}/>
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:'#8b978f',fontSize:10}} tickFormatter={(day)=>ctx.language==='bn'?toBanglaNumber(String(day ?? '')):String(day ?? '')} interval={Math.max(Math.floor(daysInMonth/6)-1,0)} minTickGap={12}/>
                <Tooltip cursor={{stroke:'#15966d',strokeWidth:1,strokeDasharray:'3 3'}} formatter={(value)=>[fmt(Number(value ?? 0)),ctx.language==='bn'?'খরচ':'Spent']} labelFormatter={(day)=>ctx.language==='bn'?`${toBanglaNumber(String(day ?? ''))} ${banglaMonths[selectedMonth.getMonth()]}`:`${String(day ?? '')} ${new Intl.DateTimeFormat('en-BD',{month:'short'}).format(selectedMonth)}`}/>
                <Area type="monotone" dataKey="amount" stroke="#15966d" fill="url(#sp)" strokeWidth={3} activeDot={{r:5,fill:'#15966d',stroke:'#fff',strokeWidth:2}}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {largestExpense&&<div className="largest-expense-highlight">
            <span className="largest-expense-icon">{categoryIcon(largestExpense.category)}</span>
            <div><span>{ctx.language==='bn'?'সর্বোচ্চ খরচ':'Largest expense'}</span><strong>{translateContent(ctx.language,largestExpense.title)}</strong></div>
            <strong className="largest-expense-amount">{fmt(Math.abs(largestExpense.amount))}</strong>
          </div>}
        </div>
        <div className="section-head budget-categories-heading"><h2>{ctx.language==='bn'?'বাজেটের বিভাগ':'Budget categories'}</h2></div>
        <div className="card budget-categories">
          {categoryTotals.filter(item=>item.amount>0).map((item,index)=>(
            <div className="category-row" key={item.category}>
              <span className="category-icon">{categoryIcon(item.category)}</span>
              <div className="category-content">
                <div className="category-meta"><span>{categoryLabel(ctx.language,item.category)}</span><strong>{fmt(item.amount)}</strong></div>
                <div className="category-track"><span style={{width:`${monthlyTotal?Math.max((item.amount/monthlyTotal)*100,8):0}%`,background:index===0?'#15966d':index===1?'#77b9a1':'#b9d7ca'}}/></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
}

function categoryIcon(category:string) { if(category==='Travel')return <Plane size={20}/>; if(category==='Groceries')return <ShoppingBag size={20}/>; if(category==='Bills')return <Landmark size={20}/>; if(category==='Food')return <Utensils size={20}/>; return <ReceiptText size={20}/> }
function categoryLabel(language:Language,category:string){
  if(category==='Food')return t(language,'food')
  if(category==='Travel')return t(language,'travel')
  if(category==='Groceries')return t(language,'groceries')
  if(category==='Bills')return t(language,'bills')
  return t(language,'other')
}
function translateMethod(language:Language,method:string){
  if(method==='Cash') return t(language,'cash')
  if(method==='bKash') return 'bKash'
  if(method==='Nagad') return 'Nagad'
  if(method==='Bank transfer') return t(language,'bankTransfer')
  return t(language,'other')
}
function translateCategory(language:Language,category:string){
  if(category==='Trip') return t(language,'trip')
  if(category==='Home') return t(language,'homeCategory')
  if(category==='Couple') return t(language,'couple')
  if(category==='Family') return t(language,'family')
  return t(language,'other')
}
function translateContent(language:Language,value:string){
  if(language==='en') return value
  const map:Record<string,string>={
    'Dhaka Trip':'ঢাকা ভ্রমণ',
    'Apartment 4B':'অ্যাপার্টমেন্ট ৪বি',
    'Office Lunch':'অফিস লাঞ্চ',
    'Dinner at Kacchi Bhai':'কাচ্চি ভাইয়ে রাতের খাবার',
    'Train tickets':'ট্রেনের টিকিট',
    'Monthly groceries':'মাসিক মুদি',
    'Electricity bill':'বিদ্যুৎ বিল',
  }
  return map[value]||value
}
function formatDate(date:string){
  const parsed=new Date(date+'T12:00:00')
  let storedLanguage=''
  try { storedLanguage=JSON.parse(localStorage.getItem('splitwise-language')||'""') } catch {}
  if(document.documentElement.lang==='bn'||storedLanguage==='bn'){
    return `${toBanglaNumber(parsed.getDate())} ${banglaMonths[parsed.getMonth()]}`
  }
  return new Intl.DateTimeFormat('en-BD',{day:'numeric',month:'short'}).format(parsed)
}

function sanitizePositiveAmount(value:string){
  const normalized=value.replace(/[^\d.]/g,'')
  const [whole='', ...decimalParts]=normalized.split('.')
  const decimal=decimalParts.join('').slice(0,2)
  return decimalParts.length ? `${whole}.${decimal}` : whole
}

function GroupsPage(ctx:AppContext) {
  const navigate=useNavigate()
  return <div className="page"><div className="section-head" style={{marginTop:4}}><div><p className="eyebrow">{t(ctx.language,'yourCircles')}</p><h1 className="page-title">{t(ctx.language,'groups')}</h1></div><button className="primary-button" onClick={()=>ctx.setSheet('group')}><Plus size={18}/> {t(ctx.language,'new')}</button></div>
    <div className="group-grid">{ctx.groups.map(g=>{const b=calculateBalances(ctx.expenses,ctx.settlements,g.id).get('me')||0;const count=ctx.language==='bn'?toBanglaNumber(g.memberIds.length):g.memberIds.length;return <button className="card group-card" key={g.id} onClick={()=>navigate('/groups/'+g.id)}><span className="group-avatar">{g.icon}</span><span><strong>{translateContent(ctx.language,g.name)}</strong><span>{translateCategory(ctx.language,g.category)} · {count} {t(ctx.language,'members')}</span></span><span className={'group-balance '+(b>=0?'positive':'negative')}>{b===0?t(ctx.language,'settled'):fmt(b)}</span><ChevronRight size={18}/></button>})}</div>
  </div>
}

function GroupDetail(ctx:AppContext) {
  const id=location.pathname.split('/').pop()||''
  const g=ctx.groups.find(x=>x.id===id)
  if(!g)return <div className="page empty">{ctx.language==='bn'?'গ্রুপ পাওয়া যায়নি':'Group not found'}</div>
  const expenses=ctx.expenses.filter(e=>e.groupId===g.id)
  const balances=calculateBalances(expenses,ctx.settlements,g.id)
  const suggestions=simplifyDebts(balances)
  return <div className="page"><button className="section-link" onClick={()=>history.back()}>← {t(ctx.language,'back')}</button><div className="section-head" style={{marginTop:8}}><div><p className="eyebrow">{translateCategory(ctx.language,g.category)}</p><h1 className="page-title">{g.icon} {translateContent(ctx.language,g.name)}</h1></div><div style={{display:'flex',gap:8}}>
    <button className="icon-button" title={ctx.language==='bn'?'সদস্য যোগ করুন':'Add members'} onClick={()=>{ctx.setSelectedGroupId(g.id);ctx.setSheet('members')}}><UserPlus size={18}/></button>
    <button className="icon-button" title={ctx.language==='bn'?'গ্রুপ চ্যাট':'Group chat'} onClick={()=>{ctx.setSelectedGroupId(g.id);ctx.setSheet('chat')}}><MessageCircle size={18}/></button>
  </div></div>
    <div className="member-strip card">
      <div className="member-strip-head"><strong>{ctx.language==='bn'?'সদস্য':'Members'}</strong><button className="section-link" onClick={()=>{ctx.setSelectedGroupId(g.id);ctx.setSheet('members')}}>{ctx.language==='bn'?'যোগ করুন':'Add friends'}</button></div>
      <div className="member-list">{g.memberIds.map(id=>{const person=PEOPLE.find(p=>p.id===id);if(!person)return null;return <div className="member-chip" key={id}><Avatar person={person} size={38}/><span>{person.name}</span></div>})}</div>
    </div>
    <div className="card form-card" style={{marginTop:14}}><h2 style={{fontSize:16,margin:'0 0 12px'}}>{t(ctx.language,'balances')}</h2>{[...balances].filter(([,v])=>v!==0).map(([pid,v])=><div className="list-row" style={{padding:'8px 0'}} key={pid}><span className="row-main"><strong>{personName(pid)}</strong></span><span className={'row-amount '+(v>0?'positive':'negative')}>{v>0?t(ctx.language,'gets'):t(ctx.language,'owes')} {fmt(Math.abs(v))}</span></div>)}</div>
    {suggestions.length>0&&<><div className="section-head"><h2>{t(ctx.language,'suggestedSettlements')}</h2></div><div className="card list-card">{suggestions.map((s,i)=><div className="list-row" key={i}><span className="icon-box"><ArrowUpRight size={20}/></span><span className="row-main"><strong>{ctx.language==='bn'?`${personName(s.from)} ${personName(s.to)}কে ${t(ctx.language,'pays')}`:`${personName(s.from)} pays ${personName(s.to)}`}</strong><span>{t(ctx.language,'suggestedPayment')}</span></span><strong>{fmt(s.amount)}</strong></div>)}</div></>}
    <div className="section-head"><h2>{t(ctx.language,'expenses')}</h2><button className="section-link" onClick={()=>ctx.setSheet('expense')}>{t(ctx.language,'addExpense')}</button></div>
    <div className="card list-card">{expenses.map(e=><div className="list-row" key={e.id}><span className="icon-box">{categoryIcon(e.category)}</span><span className="row-main"><strong>{translateContent(ctx.language,e.title)}</strong><span>{ctx.language==='bn'?`${personName(e.paidBy)} দিয়েছেন ·`:`${personName(e.paidBy)} paid ·`} {formatDate(e.date)}</span></span><strong>{fmt(e.amount)}</strong></div>)}</div>
  </div>
}

function ActivitySheet({close,expenses,groups,settlements,language}:AppContext&{close:()=>void}) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:20,opacity:0}} animate={{y:0,opacity:1}} className="sheet popup-sheet activity-sheet">
      <div className="drag"/>
      <div className="sheet-header"><h2>{t(language,'activity')}</h2><button className="icon-button" onClick={close} aria-label={t(language,'close')}><X size={19}/></button></div>
      <div className="popup-activity-content">
        <ActivityPage {...{expenses,groups,settlements,language}}/>
      </div>
    </motion.div>
  </div>
}

function FriendsSheet({close,expenses,groups,settlements,language,setExpenses,setGroups,setSettlements,setSheet,notify,setLanguage,chatMessages,setChatMessages,friendRequests,setFriendRequests,friends,setFriends,selectedGroupId,setSelectedGroupId,statementMonth,setStatementMonth,notifications,setNotifications}:AppContext&{close:()=>void}) {
  const ctx:AppContext={expenses,setExpenses,groups,setGroups,settlements,setSettlements,setSheet,notify,language,setLanguage,chatMessages,setChatMessages,friendRequests,setFriendRequests,friends,setFriends,selectedGroupId,setSelectedGroupId,statementMonth,setStatementMonth,notifications,setNotifications}
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:20,opacity:0}} animate={{y:0,opacity:1}} className="sheet popup-sheet friends-sheet">
      <div className="drag"/>
      <div className="sheet-header"><h2>{t(language,'friends')}</h2><button className="icon-button" onClick={close} aria-label={t(language,'close')}><X size={19}/></button></div>
      <FriendsPage {...ctx}/>
    </motion.div>
  </div>
}

function NotificationsSheet({close,notifications,setNotifications,setStatementMonth,setSheet,language}:AppContext&{close:()=>void}) {
  const markAllRead=()=>{
    setNotifications(previous=>previous.map(notification=>({...notification,read:true})))
  }
  const openNotification=(notification:AppNotification)=>{
    setNotifications(previous=>previous.map(item=>item.id===notification.id?{...item,read:true}:item))
    setStatementMonth(notification.month)
    setSheet('statement')
  }
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:20,opacity:0}} animate={{y:0,opacity:1}} className="sheet notifications-sheet">
      <div className="drag"/>
      <div className="sheet-header"><h2>{language==='bn'?'বিজ্ঞপ্তি':'Notifications'}</h2><div className="notification-actions"><button type="button" onClick={markAllRead}>{language==='bn'?'সব পড়া হয়েছে':'Mark all read'}</button><button className="icon-button" onClick={close} aria-label={language==='bn'?'বন্ধ':'Close'}><X size={19}/></button></div></div>
      {notifications.length===0&&<div className="empty">{language==='bn'?'কোনো নতুন বিজ্ঞপ্তি নেই':'No notifications yet'}</div>}
      <div className="card notification-list">{notifications.map(notification=>(
        <button className={'notification-row '+(notification.read?'read':'unread')} key={notification.id} onClick={()=>openNotification(notification)}>
          <span className="icon-box"><FileText size={19}/></span>
          <span className="row-main"><strong>{notification.title}</strong><span>{notification.message}</span></span>
          {!notification.read&&<span className="notification-dot"/>}
        </button>
      ))}</div>
    </motion.div>
  </div>
}

function ActivityPage(ctx:Pick<AppContext,'expenses'|'groups'|'settlements'|'language'>) {
  return <div className="page">
    <p className="eyebrow">{t(ctx.language,'updates')}</p>
    <h1 className="page-title">{t(ctx.language,'activity')}</h1>
    <div className="section-head"><h2>{t(ctx.language,'recentActivity')}</h2></div>
    <div className="card list-card">
      {ctx.expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>(
        <div className="list-row" key={e.id}>
          <span className="icon-box">{categoryIcon(e.category)}</span>
          <span className="row-main">
            <strong>{ctx.language==='bn'
              ? `${personName(e.paidBy)} ${translateContent(ctx.language,e.title)} ${t(ctx.language,'addedExpense')}`
              : `${personName(e.paidBy)} ${t(ctx.language,'addedExpense')} ${e.title}`}</strong>
            <span>{translateContent(ctx.language,ctx.groups.find(g=>g.id===e.groupId)?.name||'')} · {formatDate(e.date)}</span>
          </span>
          <strong>{fmt(e.amount)}</strong>
        </div>
      ))}
      {ctx.settlements.map(s=>(
        <div className="list-row" key={s.id}>
          <span className="icon-box"><ArrowDownLeft size={20}/></span>
          <span className="row-main">
            <strong>{ctx.language==='bn'
              ? `${personName(s.from)} ও ${personName(s.to)} হিসাব মীমাংসিত`
              : `${personName(s.from)} settled with ${personName(s.to)}`}</strong>
            <span>{translateMethod(ctx.language,s.method)} · {formatDate(s.date)}</span>
          </span>
          <strong className="positive">{fmt(s.amount)}</strong>
        </div>
      ))}
    </div>
  </div>
}

function FriendsPage(ctx:AppContext) {
  const [search,setSearch]=useState('')
  const balances=calculateBalances(ctx.expenses,ctx.settlements)
  const normalizedSearch=search.toLowerCase().trim().replace(/^@/,'')
  const friends=ctx.friends.map(id=>PEOPLE.find(p=>p.id===id)).filter((p):p is Person=>!!p)
  const searchResults=normalizedSearch
    ? PEOPLE.filter(p=>p.id!=='me'&&(p.name.toLowerCase().includes(normalizedSearch)||p.username.toLowerCase().includes(normalizedSearch)))
    : []
  const incoming=ctx.friendRequests.filter(r=>r.direction==='incoming'&&r.status==='pending')
  const outgoing=ctx.friendRequests.filter(r=>r.direction==='outgoing'&&r.status==='pending')

  const sendRequest=(person:Person)=>{
    if(ctx.friendRequests.some(r=>r.personId===person.id&&r.status==='pending'))return
    const request:FriendRequest={id:crypto.randomUUID(),personId:person.id,direction:'outgoing',status:'pending'}
    ctx.setFriendRequests([...ctx.friendRequests,request])
    ctx.notify(ctx.language==='bn'?`@${person.username}-কে বন্ধুত্বের অনুরোধ পাঠানো হয়েছে`:`Friend request sent to @${person.username}`,()=>{
      ctx.setFriendRequests(previous=>previous.filter(r=>r.id!==request.id))
    })
  }
  const acceptRequest=(request:FriendRequest)=>{
    ctx.setFriendRequests(ctx.friendRequests.map(r=>r.id===request.id?{...r,status:'accepted'}:r))
    ctx.setFriends(previous=>previous.includes(request.personId)?previous:[...previous,request.personId])
  }
  const rejectRequest=(request:FriendRequest)=>{
    ctx.setFriendRequests(ctx.friendRequests.map(r=>r.id===request.id?{...r,status:'rejected'}:r))
  }

  return <div className="page">
    <p className="eyebrow">{t(ctx.language,'people')}</p><h1 className="page-title">{t(ctx.language,'friends')}</h1>
    <div className="field" style={{marginTop:18}}>
      <div style={{position:'relative'}}><Search size={18} style={{position:'absolute',left:13,top:13,color:'#8b968f'}}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={ctx.language==='bn'?'নাম বা @username দিয়ে খুঁজুন':'Search name or @username'} style={{paddingLeft:39}}/></div>
    </div>

    {incoming.length>0&&<>
      <div className="section-head"><h2>{ctx.language==='bn'?'বন্ধুত্বের অনুরোধ':'Friend requests'}</h2></div>
      <div className="card list-card">{incoming.map(request=>{
        const person=PEOPLE.find(p=>p.id===request.personId);if(!person)return null
        return <div className="friend-request-row" key={request.id}><Avatar person={person}/><span className="row-main"><strong>{person.name}</strong><span>@{person.username}</span></span><button className="small-button" onClick={()=>acceptRequest(request)}><Check size={15}/>{ctx.language==='bn'?'গ্রহণ':'Accept'}</button><button className="icon-button" onClick={()=>rejectRequest(request)} aria-label="Reject"><X size={16}/></button></div>
      })}</div>
    </>}

    {normalizedSearch&&<>
      <div className="section-head"><h2>{ctx.language==='bn'?'খোঁজার ফলাফল':'Search results'}</h2></div>
      <div className="card list-card">{searchResults.length>0?searchResults.map(person=>{
        const isFriend=ctx.friends.includes(person.id)
        const pending=ctx.friendRequests.some(r=>r.personId===person.id&&r.status==='pending')
        return <div className="friend-request-row" key={person.id}><Avatar person={person}/><span className="row-main"><strong>{person.name}</strong><span>@{person.username}</span></span>{isFriend?<span className="friend-status">{ctx.language==='bn'?'বন্ধু':'Friend'}</span>:pending?<span className="friend-status"><Clock3 size={14}/>{ctx.language==='bn'?'পেন্ডিং':'Pending'}</span>:<button className="small-button" onClick={()=>sendRequest(person)}><UserPlus size={15}/>{ctx.language==='bn'?'অনুরোধ':'Request'}</button>}</div>
      }):<div className="empty">{ctx.language==='bn'?'কোনো ব্যবহারকারী পাওয়া যায়নি':'No user found'}</div>}</div>
    </>}

    {outgoing.length>0&&<>
      <div className="section-head"><h2>{ctx.language==='bn'?'পাঠানো অনুরোধ':'Sent requests'}</h2></div>
      <div className="card list-card">{outgoing.map(request=>{
        const person=PEOPLE.find(p=>p.id===request.personId);if(!person)return null
        return <div className="friend-request-row" key={request.id}><Avatar person={person}/><span className="row-main"><strong>{person.name}</strong><span>@{person.username}</span></span><span className="friend-status"><Clock3 size={14}/>{ctx.language==='bn'?'পেন্ডিং':'Pending'}</span></div>
      })}</div>
    </>}

    <div className="section-head"><h2>{ctx.language==='bn'?'আপনার বন্ধু':'Your friends'}</h2></div>
    <div className="card list-card">{friends.map(p=>{
      const b=balances.get(p.id)||0
      return <div className="list-row" key={p.id}><Avatar person={p}/><span className="row-main"><strong>{p.name}</strong><span>@{p.username} · {b===0?t(ctx.language,'allSettled'):b>0?(ctx.language==='bn'?`${personName('me')} ${p.name}-কে দেনা`: `${personName('me')} owes ${p.name}`):(ctx.language==='bn'?`${p.name} আপনার কাছে ঋণী`:`${p.name} owes you`)}</span></span><span className={'row-amount '+(b>0?'negative':'positive')}>{b===0?'':fmt(Math.abs(-b))}</span></div>
    })}</div>
  </div>
}

function ExpenseSummarySheet({close,expenses,statementMonth,language}:AppContext&{close:()=>void}) {
  const monthExpenses=expenses.filter(e=>e.date.slice(0,7)===statementMonth)
  const total=monthExpenses.reduce((sum,e)=>sum+Math.abs(e.amount),0)
  const largest=monthExpenses.slice().sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount))[0]
  const categories=['Food','Travel','Groceries','Bills'].map(category=>({
    category,
    amount:monthExpenses.filter(e=>e.category===category).reduce((sum,e)=>sum+Math.abs(e.amount),0),
  })).sort((a,b)=>b.amount-a.amount)
  const monthDate=new Date(statementMonth+'-01T12:00:00')
  const monthLabel=new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-BD',{month:'long',year:'numeric'}).format(monthDate)

  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet expense-summary-sheet">
      <div className="drag"/>
      <div className="sheet-header"><div><p className="eyebrow">{monthLabel}</p><h2>{language==='bn'?'মাসিক খরচের সারাংশ':'Expense summary'}</h2></div><button className="icon-button" onClick={close} aria-label={language==='bn'?'বন্ধ':'Close'}><X size={19}/></button></div>
      <div className="expense-summary-hero">
        <span>{language==='bn'?'মোট খরচ':'Total expenses'}</span>
        <strong>{fmt(total)}</strong>
        <div><span>{monthExpenses.length} {language==='bn'?'টি লেনদেন':'transactions'}</span><span>{language==='bn'?'গড়':'Average'} {fmt(Math.round(total/Math.max(monthExpenses.length,1)))}</span></div>
      </div>
      {largest&&<div className="expense-summary-largest">
        <span className="largest-expense-icon">{categoryIcon(largest.category)}</span>
        <div><span>{language==='bn'?'সর্বোচ্চ খরচ':'Largest expense'}</span><strong>{translateContent(language,largest.title)}</strong></div>
        <strong>{fmt(Math.abs(largest.amount))}</strong>
      </div>}
      <div className="section-head"><h2>{language==='bn'?'ক্যাটাগরি':'Categories'}</h2></div>
      <div className="expense-summary-categories">
        {categories.filter(item=>item.amount>0).map(item=>{
          const percent=total?Math.round((item.amount/total)*100):0
          return <div className="expense-summary-category" key={item.category}>
            <span className="category-icon">{categoryIcon(item.category)}</span>
            <div><div className="category-meta"><span>{categoryLabel(language,item.category)}</span><strong>{fmt(item.amount)} · {percent}%</strong></div><div className="category-track"><span style={{width:`${percent}%`}}/></div></div>
          </div>
        })}
      </div>
      {monthExpenses.length===0&&<div className="empty">{language==='bn'?'এই মাসে কোনো খরচ নেই':'No expenses in this month'}</div>}
    </motion.div>
  </div>
}

function MonthlyStatementSheet({close,expenses,settlements,statementMonth,language,notify}:AppContext&{close:()=>void}) {
  const monthExpenses=expenses.filter(e=>e.date.slice(0,7)===statementMonth)
  const total=monthExpenses.reduce((sum,e)=>sum+Math.abs(e.amount),0)
  const monthDate=new Date(statementMonth+'-01T12:00:00')
  const monthLabel=new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-BD',{month:'long',year:'numeric'}).format(monthDate)
  const previousDate=new Date(monthDate.getFullYear(),monthDate.getMonth()-1,1)
  const previousKey=`${previousDate.getFullYear()}-${String(previousDate.getMonth()+1).padStart(2,'0')}`
  const previousExpenses=expenses.filter(e=>e.date.slice(0,7)===previousKey)
  const previousTotal=previousExpenses.reduce((sum,e)=>sum+Math.abs(e.amount),0)
  const comparison=previousTotal===0?null:((total-previousTotal)/previousTotal)*100
  const largest=monthExpenses.slice().sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount))[0]
  const lowest=monthExpenses.slice().sort((a,b)=>Math.abs(a.amount)-Math.abs(b.amount))[0]
  const dailyTotals=monthExpenses.reduce<Record<string,number>>((result,e)=>{
    result[e.date]=(result[e.date]||0)+Math.abs(e.amount)
    return result
  },{})
  const busiestEntry=Object.entries(dailyTotals).sort((a,b)=>b[1]-a[1])[0]
  const monthSettlements=settlements.filter(s=>s.date.slice(0,7)===statementMonth)
  const settlementTotal=monthSettlements.reduce((sum,s)=>sum+Math.abs(s.amount),0)
  const payerTotals=monthExpenses.reduce<Record<string,number>>((result,e)=>{
    result[e.paidBy]=(result[e.paidBy]||0)+Math.abs(e.amount)
    return result
  },{})
  const categories=['Food','Travel','Groceries','Bills'].map(category=>({
    category,
    amount:monthExpenses.filter(e=>e.category===category).reduce((sum,e)=>sum+Math.abs(e.amount),0),
  })).sort((a,b)=>b.amount-a.amount)

  const downloadPdf=()=>{
    const pdf=new jsPDF()
    pdf.setFillColor(21,150,109)
    pdf.rect(0,0,210,34,'F')
    pdf.setTextColor(255,255,255)
    pdf.setFontSize(18)
    pdf.text('Splitly Monthly Statement',14,21)
    pdf.setTextColor(24,33,29)
    pdf.setFontSize(12)
    pdf.text(monthLabel,14,48)
    pdf.setFontSize(14)
    pdf.text(`Total expenses: ${fmt(total)}`,14,64)
    pdf.setFontSize(11)
    pdf.text(`Transactions: ${monthExpenses.length}`,14,74)
    pdf.text(`Average: ${fmt(Math.round(total/Math.max(monthExpenses.length,1)))}`,14,84)
    if(comparison!==null)pdf.text(`Month-over-month: ${comparison>=0?'+' :''}${comparison.toFixed(1)}%`,14,92)
    pdf.text(`Settlements: ${monthSettlements.length} (${fmt(settlementTotal)})`,14,100)
    if(largest)pdf.text(`Largest expense: ${largest.title} - ${fmt(Math.abs(largest.amount))}`,14,108)
    if(lowest)pdf.text(`Lowest expense: ${lowest.title} - ${fmt(Math.abs(lowest.amount))}`,14,116)
    if(busiestEntry)pdf.text(`Highest-spend day: ${formatDate(busiestEntry[0])} - ${fmt(busiestEntry[1])}`,14,124)

    pdf.setFontSize(13)
    pdf.text('Category breakdown',14,138)
    let y=150
    categories.filter(item=>item.amount>0).forEach(item=>{
      pdf.setFontSize(10)
      pdf.text(`${categoryLabel('en',item.category)}: ${fmt(item.amount)}`,14,y)
      y+=8
    })

    y+=4
    pdf.setFontSize(13)
    pdf.text('Paid by',14,y)
    y+=10
    pdf.setFontSize(10)
    Object.entries(payerTotals).sort((a,b)=>b[1]-a[1]).forEach(([personId,amount])=>{
      pdf.text(`${personName(personId)}: ${fmt(amount)}`,14,y)
      y+=8
    })

    y+=8
    pdf.setFontSize(13)
    pdf.text('Expense details',14,y)
    y+=10
    pdf.setFontSize(9)
    monthExpenses.forEach(expense=>{
      if(y>278){pdf.addPage();y=20}
      pdf.text(`${expense.title} - ${fmt(Math.abs(expense.amount))}`,14,y)
      y+=7
    })
    const blob=pdf.output('blob')
    const url=URL.createObjectURL(blob)
    const link=document.createElement('a')
    link.href=url
    link.download=`Splitly-${statementMonth}-statement.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  const shareStatement=async()=>{
    const text=`${monthLabel} - Splitly: ${fmt(total)} across ${monthExpenses.length} expenses`
    try{
      if(navigator.share)await navigator.share({title:'Monthly financial statement',text,url:window.location.href})
      else{
        await navigator.clipboard.writeText(`${text} ${window.location.href}`)
        notify(language==='bn'?'শেয়ার করার জন্য লিংক কপি হয়েছে':'Statement link copied')
      }
    }catch{}
  }

  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet statement-sheet">
      <div className="drag"/>
      <div className="sheet-header"><div><p className="eyebrow">{language==='bn'?'মাসিক আর্থিক বিবরণী':'Monthly financial statement'}</p><h2>{monthLabel}</h2></div><button className="icon-button" onClick={close} aria-label={language==='bn'?'বন্ধ':'Close'}><X size={19}/></button></div>
      <div className="statement-summary">
        <div><span>{language==='bn'?'মোট খরচ':'Total expenses'}</span><strong>{fmt(total)}</strong></div>
        <div><span>{language==='bn'?'লেনদেন':'Transactions'}</span><strong>{monthExpenses.length}</strong></div>
        <div><span>{language==='bn'?'গড়':'Average'}</span><strong>{fmt(Math.round(total/Math.max(monthExpenses.length,1)))}</strong></div>
      </div>
      {comparison!==null&&<div className={'statement-comparison '+(comparison<=0?'down':'up')}>{comparison<=0?'↓':'↑'} {Math.abs(comparison).toFixed(1)}% {language==='bn'?'গত মাসের তুলনায়':'vs previous month'}</div>}
      {comparison===null&&<div className="statement-comparison">{language==='bn'?'গত মাসের ডেটা নেই':'No previous month comparison available'}</div>}
      <div className="statement-insights">
        <div><span>{language==='bn'?'সর্বোচ্চ':'Largest'}</span><strong>{largest?translateContent(language,largest.title):'-'}</strong><small>{largest?fmt(Math.abs(largest.amount)):'-'}</small></div>
        <div><span>{language==='bn'?'সর্বনিম্ন':'Lowest'}</span><strong>{lowest?translateContent(language,lowest.title):'-'}</strong><small>{lowest?fmt(Math.abs(lowest.amount)):'-'}</small></div>
        <div><span>{language==='bn'?'সবচেয়ে ব্যয়বহুল দিন':'Highest-spend day'}</span><strong>{busiestEntry?formatDate(busiestEntry[0]):'-'}</strong><small>{busiestEntry?fmt(busiestEntry[1]):'-'}</small></div>
        <div><span>{language==='bn'?'হিসাব মীমাংসিত':'Settlements'}</span><strong>{monthSettlements.length} {language==='bn'?'টি':'payments'}</strong><small>{fmt(settlementTotal)}</small></div>
      </div>
      {Object.keys(payerTotals).length>0&&<>
        <div className="section-head"><h2>{language==='bn'?'যিনি খরচ করেছেন':'Paid by'}</h2></div>
        <div className="statement-payers">{Object.entries(payerTotals).sort((a,b)=>b[1]-a[1]).map(([personId,amount])=><div key={personId}><span>{personName(personId)}</span><strong>{fmt(amount)}</strong></div>)}</div>
      </>}
      <div className="section-head"><h2>{language==='bn'?'ক্যাটাগরি অনুসারে':'By category'}</h2></div>
      <div className="statement-categories">
        {categories.filter(item=>item.amount>0).map(item=><div key={item.category}><span>{categoryLabel(language,item.category)}</span><strong>{fmt(item.amount)}</strong></div>)}
        {categories.every(item=>item.amount===0)&&<div className="empty">{language==='bn'?'কোনো খরচ নেই':'No expenses for this month'}</div>}
      </div>
      <div className="statement-actions">
        <button className="secondary-button" type="button" onClick={shareStatement}><Share2 size={18}/>{language==='bn'?'শেয়ার':'Share'}</button>
        <button className="primary-button" type="button" onClick={downloadPdf}><Download size={18}/>{language==='bn'?'PDF ডাউনলোড':'Download PDF'}</button>
      </div>
    </motion.div>
  </div>
}

function ProfilePage({dark,setDark,language,setLanguage,onLogout}:{dark:boolean,setDark:(v:boolean|((v:boolean)=>boolean))=>void;language:Language;setLanguage:Dispatch<SetStateAction<Language>>;onLogout:()=>void}) {
  const enableBrowserNotifications=async()=>{
    if(!('Notification' in window))return
    await Notification.requestPermission()
  }
  return <div className="page"><p className="eyebrow">{t(language,'account')}</p><h1 className="page-title">{t(language,'profile')}</h1><div className="card" style={{padding:18,marginTop:18,display:'flex',alignItems:'center',gap:12}}><Avatar person={PEOPLE[0]} size={56}/><div><strong>Irfan Ahmed</strong><div className="eyebrow">irfan@example.com</div></div></div><div className="section-head"><h2>{t(language,'settings')}</h2></div><div className="card list-card">
    <button className="list-row" onClick={()=>setDark(v=>!v)}><span className="icon-box">{dark?<Sun size={20}/>:<Moon size={20}/>}</span><span className="row-main"><strong>{t(language,'appearance')}</strong><span>{dark?t(language,'darkMode'):t(language,'lightMode')}</span></span><ChevronRight size={18}/></button>
    <button className="list-row" onClick={()=>setLanguage(language==='en'?'bn':'en')}><span className="icon-box"><Settings size={20}/></span><span className="row-main"><strong>{language==='bn'?'ভাষা':'Language'}</strong><span>{language==='bn'?'বাংলা · Bangla':'English · ইংরেজি'}</span></span><ChevronRight size={18}/></button>
    <button className="list-row" onClick={enableBrowserNotifications}><span className="icon-box"><Bell size={20}/></span><span className="row-main"><strong>{language==='bn'?'বিজ্ঞপ্তি':'Notifications'}</strong><span>{language==='bn'?'মাস শেষের বিবরণী পেতে':'Enable monthly statement alerts'}</span></span><ChevronRight size={18}/></button>
    <button className="list-row"><span className="icon-box"><WalletCards size={20}/></span><span className="row-main"><strong>{t(language,'currency')}</strong><span>{t(language,'currencyName')} (৳)</span></span><ChevronRight size={18}/></button>
    <button className="list-row" onClick={onLogout} style={{color:'#b54c4c'}}><span className="icon-box" style={{background:'#faeded',color:'#b54c4c'}}><LogOut size={20}/></span><span className="row-main"><strong>{t(language,'logout')}</strong></span></button>
  </div></div>
}

function AuthPage({language,setLanguage,onLogin}:{language:Language;setLanguage:Dispatch<SetStateAction<Language>>;onLogin:()=>void}) {
  const [mode,setMode]=useState<'login'|'register'|'forgot'>('login')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [name,setName]=useState('')
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')

  const copy={
    login:language==='bn'?'লগ ইন':'Welcome back',
    register:language==='bn'?'অ্যাকাউন্ট তৈরি করুন':'Create your account',
    forgot:language==='bn'?'পাসওয়ার্ড রিসেট':'Reset password',
  }

  const submit=(event:FormEvent)=>{
    event.preventDefault()
    setError('')
    setMessage('')
    if(!email.includes('@')){setError(language==='bn'?'সঠিক ইমেইল দিন':'Enter a valid email');return}
    if(mode==='forgot'){
      setMessage(language==='bn'?'রিসেট লিংক পাঠানোর অনুরোধ সংরক্ষিত হয়েছে':'Password reset instructions have been sent')
      return
    }
    if(mode==='register'&&!name.trim()){setError(language==='bn'?'আপনার নাম দিন':'Enter your full name');return}
    if(password.length<6){setError(language==='bn'?'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে':'Password must be at least 6 characters');return}
    onLogin()
  }

  return <main className="auth-shell">
    <div className="auth-card">
      <div className="auth-brand">
        <div className="brand-mark"><CircleDollarSign size={22}/></div>
        <strong>Splitly</strong>
      </div>
      <button className="auth-language" type="button" onClick={()=>setLanguage(language==='en'?'bn':'en')}>
        {language==='bn'?'English':'বাংলা'}
      </button>
      <h1>{copy[mode]}</h1>
      <p className="auth-subtitle">
        {mode==='login'
          ? (language==='bn'?'আপনার খরচ ও হিসাব পরিচালনা করুন':'Sign in to manage your shared expenses')
          : mode==='register'
            ? (language==='bn'?'খরচ ভাগ করতে একটি অ্যাকাউন্ট শুরু করুন':'Start sharing expenses with friends')
            : (language==='bn'?'ইমেইলে রিসেট নির্দেশনা পাঠান':'Enter your email to receive reset instructions')}
      </p>
      <form className="auth-form" onSubmit={submit}>
        {mode==='register'&&<div className="field"><label>{language==='bn'?'পূর্ণ নাম':'Full name'}</label><input value={name} onChange={e=>setName(e.target.value)} placeholder={language==='bn'?'ইরফান আহমেদ':'Irfan Ahmed'} autoComplete="name"/></div>}
        <div className="field"><label>{language==='bn'?'ইমেইল':'Email'}</label><input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="you@example.com" autoComplete="email"/></div>
        {mode!=='forgot'&&<div className="field"><label>{language==='bn'?'পাসওয়ার্ড':'Password'}</label><input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="••••••••" autoComplete={mode==='register'?'new-password':'current-password'}/></div>}
        {error&&<div className="auth-error">{error}</div>}
        {message&&<div className="auth-message">{message}</div>}
        <button className="primary-button full-button" type="submit">
          {mode==='login'?(language==='bn'?'লগ ইন':'Log in'):mode==='register'?(language==='bn'?'অ্যাকাউন্ট তৈরি করুন':'Create account'):(language==='bn'?'রিসেট লিংক পাঠান':'Send reset link')}
        </button>
      </form>
      {mode==='login'&&<>
        <button className="auth-link" type="button" onClick={()=>setMode('forgot')}>{language==='bn'?'পাসওয়ার্ড ভুলে গেছেন?':'Forgot password?'}</button>
        <div className="auth-divider"><span>{language==='bn'?'অথবা':'or'}</span></div>
        <button className="google-button" type="button" onClick={()=>onLogin()}>
          <span className="google-g">G</span>{language==='bn'?'Google দিয়ে চালিয়ে যান':'Continue with Google'}
        </button>
      </>}
      {mode==='forgot'&&<button className="auth-link" type="button" onClick={()=>setMode('login')}>{language==='bn'?'লগ ইন ফিরে যান':'Back to login'}</button>}
      {mode==='register'&&<p className="auth-switch">{language==='bn'?'ইতিমধ্যে অ্যাকাউন্ট আছে?':'Already have an account?'}</p>}
      {mode==='register'&&<button className="auth-link" type="button" onClick={()=>setMode('login')}>{language==='bn'?'লগ ইন করুন':'Log in'}</button>}
      {mode==='login'&&<p className="auth-switch">{language==='bn'?'নতুন ব্যবহারকারী?':'New to Splitly?'}</p>}
      {mode==='login'&&<button className="auth-link" type="button" onClick={()=>setMode('register')}>{language==='bn'?'অ্যাকাউন্ট তৈরি করুন':'Create an account'}</button>}
    </div>
  </main>
}

function MembersSheet({close,groups,setGroups,selectedGroupId,notify,language}:AppContext&{close:()=>void}) {
  const group=groups.find(g=>g.id===selectedGroupId)
  if(!group)return null
  const available=PEOPLE.filter(p=>p.id!=='me'&&!group.memberIds.includes(p.id))
  const addMember=(personId:string)=>{
    setGroups(groups.map(g=>g.id===group.id?{...g,memberIds:[...g.memberIds,personId]}:g))
    notify(language==='bn'?'বন্ধুকে গ্রুপে যোগ করা হয়েছে':'Friend added to group',()=>{
      setGroups(previous=>previous.map(g=>g.id===group.id?{...g,memberIds:g.memberIds.filter(id=>id!==personId)}:g))
    })
  }
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet">
      <div className="drag"/>
      <div className="sheet-header"><h2>{language==='bn'?'গ্রুপের সদস্য':'Group members'}</h2><button className="icon-button" onClick={close} aria-label={language==='bn'?'বন্ধ':'Close'}><X size={19}/></button></div>
      <div className="member-manager">
        {group.memberIds.map(id=>{const person=PEOPLE.find(p=>p.id===id);if(!person)return null;return <div className="member-manager-row" key={id}><Avatar person={person}/><strong>{person.name}</strong><span>{id==='me'?(language==='bn'?'আপনি':'You'):(language==='bn'?'সদস্য':'Member')}</span></div>})}
      </div>
      {available.length>0&&<>
        <div className="section-head"><h2>{language==='bn'?'নতুন বন্ধু যোগ করুন':'Add friends'}</h2></div>
        <div className="card list-card">{available.map(person=><div className="member-manager-row" key={person.id}><Avatar person={person}/><strong>{person.name}</strong><button className="small-button" onClick={()=>addMember(person.id)}><UserPlus size={15}/> {language==='bn'?'যোগ করুন':'Add'}</button></div>)}</div>
      </>}
      {available.length===0&&<div className="empty">{language==='bn'?'সব বন্ধু ইতিমধ্যে সদস্য':'All friends are already members'}</div>}
    </motion.div>
  </div>
}

function GroupChatSheet({close,chatMessages,setChatMessages,selectedGroupId,groups,language,notify}:AppContext&{close:()=>void}) {
  const [text,setText]=useState('')
  const group=groups.find(g=>g.id===selectedGroupId)
  if(!group)return null
  const messages=chatMessages.filter(message=>message.groupId===group.id)
  const send=(event:FormEvent)=>{
    event.preventDefault()
    const clean=text.trim()
    if(!clean)return
    const message:ChatMessage={id:crypto.randomUUID(),groupId:group.id,senderId:'me',text:clean,sentAt:new Date().toISOString()}
    setChatMessages([...chatMessages,message])
    notify(language==='bn'?'বার্তা পাঠানো হয়েছে':'Message sent',()=>{
      setChatMessages(previous=>previous.filter(item=>item.id!==message.id))
    })
    setText('')
  }
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet chat-sheet">
      <div className="drag"/>
      <div className="sheet-header"><div><p className="eyebrow">{language==='bn'?'গ্রুপ চ্যাট':'Group chat'}</p><h2>{translateContent(language,group.name)}</h2></div><button className="icon-button" onClick={close} aria-label={language==='bn'?'বন্ধ':'Close'}><X size={19}/></button></div>
      <div className="chat-messages">
        {messages.length===0&&<div className="chat-empty">{language==='bn'?'এই গ্রুপে প্রথম বার্তা পাঠান':'Start the conversation with this group'}</div>}
        {messages.map(message=>{
          const sender=PEOPLE.find(p=>p.id===message.senderId)
          const mine=message.senderId==='me'
          return <div className={'chat-bubble-row '+(mine?'mine':'')} key={message.id}>
            {!mine&&sender&&<Avatar person={sender} size={32}/>}
            <div><span className="chat-sender">{mine?(language==='bn'?'আপনি':'You'):sender?.name}</span><div className="chat-bubble">{message.text}</div></div>
          </div>
        })}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input value={text} onChange={e=>setText(e.target.value)} placeholder={language==='bn'?'বার্তা লিখুন…':'Write a message…'} />
        <button className="chat-send" type="submit" aria-label={language==='bn'?'পাঠান':'Send'}><Send size={19}/></button>
      </form>
    </motion.div>
  </div>
}

function ExpenseSheet({close,expenses,setExpenses,groups,notify}:AppContext&{close:()=>void}) {
  const [title,setTitle]=useState('')
  const [amount,setAmount]=useState('')
  const [paidBy,setPaidBy]=useState('me')
  const [groupId,setGroupId]=useState(groups[0]?.id||'')
  const [split,setSplit]=useState<'equal'|'exact'|'percentage'>('equal')
  const language=document.documentElement.lang==='bn'?'bn':'en'
  const submit=(e:FormEvent)=>{
    e.preventDefault()
    const numericAmount=Number(amount)
    const paisa=Math.round(numericAmount*100)
    if(!title.trim()||!groupId||!Number.isFinite(numericAmount)||numericAmount<=0)return notify(t(language,'completeFields'))
    const group=groups.find(g=>g.id===groupId)
    const expense:Expense={id:crypto.randomUUID(),title:title.trim(),amount:paisa,paidBy,date:new Date().toISOString().slice(0,10),groupId,category:'Food',participants:group?.memberIds||['me','maya','arif','nabila']}
    setExpenses([expense,...expenses])
    notify(t(language,'expenseAdded'),()=>setExpenses(previous=>previous.filter(item=>item.id!==expense.id)))
    close()
  }
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet"><div className="drag"/><div className="sheet-header"><h2>{t(language,'addExpense')}</h2><button className="icon-button" onClick={close} aria-label={t(language,'close')}><X size={19}/></button></div><form onSubmit={submit}>
    <div className="field"><label>{t(language,'title')}</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder={t(language,'titlePlaceholder')}/></div>
    <div className="field"><label>{t(language,'amount')}</label><input value={amount} onChange={e=>setAmount(sanitizePositiveAmount(e.target.value))} type="text" inputMode="decimal" pattern="[0-9]*[.]?[0-9]{0,2}" placeholder="৳ 0.00"/></div>
    <div className="field"><label>{t(language,'paidBy')}</label><select value={paidBy} onChange={e=>setPaidBy(e.target.value)}>{PEOPLE.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></div>
    <div className="field"><label>{t(language,'groups')}</label><select value={groupId} onChange={e=>setGroupId(e.target.value)}>{groups.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></div>
    <div className="field"><label>{t(language,'splitMethod')}</label><div className="segmented">{(['equal','exact','percentage'] as const).map(v=><button type="button" key={v} className={'segment '+(split===v?'active':'')} onClick={()=>setSplit(v)}>{v==='equal'?t(language,'equally'):v==='exact'?t(language,'exact'):t(language,'percentage')}</button>)}</div></div>
    <button className="primary-button full-button" type="submit">{t(language,'saveExpense')}</button>
  </form></motion.div></div>
}

function GroupSheet({close,groups,setGroups,notify}:AppContext&{close:()=>void}) {
  const [name,setName]=useState('')
  const [category,setCategory]=useState('Trip')
  const language=document.documentElement.lang==='bn'?'bn':'en'
  const submit=(e:FormEvent)=>{e.preventDefault(); if(!name.trim())return notify(language==='bn'?'গ্রুপের নাম দিন':'Enter a group name'); setGroups([{id:crypto.randomUUID(),name:name.trim(),icon:category==='Home'?'🏠':category==='Trip'?'✈️':'👥',category,memberIds:['me','maya','arif']},...groups]);notify(t(language,'groupCreated'));close()}
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet"><div className="drag"/><div className="sheet-header"><h2>{t(language,'createGroup')}</h2><button className="icon-button" onClick={close} aria-label={t(language,'close')}><X size={19}/></button></div><form onSubmit={submit}><div className="field"><label>{t(language,'groupName')}</label><input value={name} onChange={e=>setName(e.target.value)} placeholder={t(language,'groupPlaceholder')}/></div><div className="field"><label>{t(language,'category')}</label><select value={category} onChange={e=>setCategory(e.target.value)}><option value="Trip">{t(language,'trip')}</option><option value="Home">{t(language,'homeCategory')}</option><option value="Couple">{t(language,'couple')}</option><option value="Family">{t(language,'family')}</option><option value="Other">{t(language,'other')}</option></select></div><button className="primary-button full-button">{t(language,'createGroup')}</button></form></motion.div></div>
}

function SettlementSheet({close,settlements,setSettlements,notify}:AppContext&{close:()=>void}) {
  const [to,setTo]=useState('maya'); const [amount,setAmount]=useState(''); const [method,setMethod]=useState('bKash')
  const language=document.documentElement.lang==='bn'?'bn':'en'
  const submit=(e:FormEvent)=>{
    e.preventDefault()
    const numericAmount=Number(amount)
    const paisa=Math.round(numericAmount*100)
    if(!Number.isFinite(numericAmount)||numericAmount<=0)return notify(t(language,'validAmount'))
    const settlement:Settlement={id:crypto.randomUUID(),from:'me',to,amount:paisa,method,date:new Date().toISOString().slice(0,10)}
    setSettlements([...settlements,settlement])
    notify(t(language,'settlementRecorded'),()=>setSettlements(previous=>previous.filter(item=>item.id!==settlement.id)))
    close()
  }
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><motion.div initial={{y:40,opacity:0}} animate={{y:0,opacity:1}} className="sheet"><div className="drag"/><div className="sheet-header"><h2>{t(language,'recordSettlement')}</h2><button className="icon-button" onClick={close} aria-label={t(language,'close')}><X size={19}/></button></div><form onSubmit={submit}><div className="field"><label>{t(language,'pay')}</label><select value={to} onChange={e=>setTo(e.target.value)}>{PEOPLE.filter(p=>p.id!=='me').map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></div><div className="field"><label>{t(language,'amount')}</label><input value={amount} onChange={e=>setAmount(sanitizePositiveAmount(e.target.value))} type="text" inputMode="decimal" pattern="[0-9]*[.]?[0-9]{0,2}" placeholder="৳ ০.০০"/></div><div className="field"><label>{t(language,'method')}</label><select value={method} onChange={e=>setMethod(e.target.value)}><option value="Cash">{t(language,'cash')}</option><option value="bKash">bKash</option><option value="Nagad">Nagad</option><option value="Bank transfer">{t(language,'bankTransfer')}</option><option value="Other">{t(language,'other')}</option></select></div><button className="primary-button full-button">{t(language,'recordSettlement')}</button></form></motion.div></div>
}

export default function App(){ return <BrowserRouter><Shell/></BrowserRouter> }
