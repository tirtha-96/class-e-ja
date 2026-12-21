package com.classeja.app;

import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ClassEJaNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The app picks readable button colors itself, so Android's own gray veil is not needed.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
    }
}
