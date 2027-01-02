package com.splitly.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.parseColor("#F4F6F3"));
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            Insets nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
            boolean keyboardOpen = insets.isVisible(WindowInsetsCompat.Type.ime());
            view.setPadding(nav.left, 0, nav.right, keyboardOpen ? 0 : nav.bottom);

            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.navigationBars(), Insets.NONE)
                .build();
        });
    }
}
