export type Language = 'en' | 'bn'

export const translations = {
  en: {
    home:'Home', groups:'Groups', activity:'Activity', friends:'Friends', profile:'Profile',
    addExpense:'Add expense', createGroup:'Create group', settleUp:'Settle up', addFriend:'Add friend',
    goodMorning:'Good morning, Irfan', netBalance:'Net balance', owed:'You are owed', owe:'You owe',
    quickActions:'Quick actions', recentActivity:'Recent activity', seeAll:'See all',
    monthlySpending:'Monthly spending', members:'members', settled:'Settled', youPaid:'You paid',
    youBorrowed:'You borrowed', yourCircles:'Your circles', new:'New', trip:'Trip', homeCategory:'Home',
    couple:'Couple', family:'Family', other:'Other', balances:'Balances', gets:'gets', pays:'pays',
    owes:'owes', suggestedSettlements:'Suggested settlements', suggestedPayment:'Suggested payment',
    expenses:'Expenses', back:'Back', updates:'Updates', people:'People', searchFriends:'Search friends',
    allSettled:'All settled', owesYou:'owes you', youOwe:'You owe', account:'Account',
    settings:'Settings', appearance:'Appearance', darkMode:'Dark mode', lightMode:'Light mode',
    currency:'Currency', currencyName:'Bangladeshi Taka', logout:'Log out', title:'Title',
    titlePlaceholder:'e.g. Dinner at Kacchi Bhai', amount:'Amount', paidBy:'Paid by', splitMethod:'Split method',
    equally:'Equally', exact:'Exact', percentage:'Percentage', saveExpense:'Save expense',
    completeFields:'Complete the title and amount', expenseAdded:'Expense added',
    groupName:'Group name', groupPlaceholder:'Weekend trip', category:'Category', groupCreated:'Group created',
    recordSettlement:'Record settlement', pay:'Pay', method:'Method', cash:'Cash', bankTransfer:'Bank transfer',
    validAmount:'Enter a valid amount', settlementRecorded:'Settlement recorded', close:'Close',
    food:'Food', travel:'Travel', groceries:'Groceries', bills:'Bills', officeLunch:'Office Lunch',
    friendAdded:'Friend invitation sent', addedExpense:'added', paymentUpdates:'Payment updates',
  },
  bn: {
    home:'হোম', groups:'গ্রুপ', activity:'কার্যক্রম', friends:'বন্ধু', profile:'প্রোফাইল',
    addExpense:'খরচ যোগ করুন', createGroup:'গ্রুপ তৈরি করুন', settleUp:'হিসাব মিটান', addFriend:'বন্ধু যোগ করুন',
    goodMorning:'শুভ সকাল, ইরফান', netBalance:'নিট ব্যালেন্স', owed:'পাওনা আছে', owe:'আপনার দেনা',
    quickActions:'দ্রুত কাজ', recentActivity:'সাম্প্রতিক কার্যক্রম', seeAll:'সব দেখুন',
    monthlySpending:'মাসিক খরচ', members:'সদস্য', settled:'হিসাব মীমাংসিত', youPaid:'আপনি দিয়েছেন',
    youBorrowed:'আপনি ঋণী', yourCircles:'আপনার গ্রুপ', new:'নতুন', trip:'ভ্রমণ', homeCategory:'বাসা',
    couple:'দম্পতি', family:'পরিবার', other:'অন্যান্য', balances:'ব্যালেন্স', gets:'পাবে', pays:'পেমেন্ট',
    owes:'দেনা', suggestedSettlements:'প্রস্তাবিত হিসাব', suggestedPayment:'প্রস্তাবিত পেমেন্ট',
    expenses:'খরচের তালিকা', back:'পিছনে', updates:'আপডেট', people:'মানুষ', searchFriends:'বন্ধু খুঁজুন',
    allSettled:'সব হিসাব মীমাংসিত', owesYou:'আপনার কাছে ঋণী', youOwe:'আপনার দেনা',
    account:'অ্যাকাউন্ট', settings:'সেটিংস', appearance:'থিম', darkMode:'ডার্ক মোড', lightMode:'লাইট মোড',
    currency:'মুদ্রা', currencyName:'বাংলাদেশি টাকা', logout:'লগ আউট', title:'নাম',
    titlePlaceholder:'যেমন: কাঞ্চি ভাইতে রাতের খাবার', amount:'পরিমাণ', paidBy:'যিনি দিয়েছেন', splitMethod:'ভাগ করার পদ্ধতি',
    equally:'সমান ভাগ', exact:'নির্দিষ্ট', percentage:'শতাংশ', saveExpense:'খরচ সংরক্ষণ',
    completeFields:'নাম এবং পরিমাণ পূরণ করুন', expenseAdded:'খরচ যোগ হয়েছে',
    groupName:'গ্রুপের নাম', groupPlaceholder:'সাপ্তাহিক ভ্রমণ', category:'ধরণ', groupCreated:'গ্রুপ তৈরি হয়েছে',
    recordSettlement:'পেমেন্ট হিসাব করুন', pay:'পেমেন্ট করুন', method:'পদ্ধতি', cash:'নগদ', bankTransfer:'ব্যাংক ট্রান্সফার',
    validAmount:'সঠিক পরিমাণ দিন', settlementRecorded:'পেমেন্ট হিসাব সংরক্ষিত হয়েছে', close:'বন্ধ',
    food:'খাবার', travel:'যাতায়াত', groceries:'মুদি', bills:'বিল', officeLunch:'অফিস লাঞ্চ',
    friendAdded:'বন্ধুর আমন্ত্রণ পাঠানো হয়েছে', addedExpense:'যোগ করেছেন', paymentUpdates:'পেমেন্ট আপডেট',
  }
} as const

export type TranslationKey = keyof typeof translations.en
export const t = (language:Language, key:TranslationKey) => translations[language][key]

