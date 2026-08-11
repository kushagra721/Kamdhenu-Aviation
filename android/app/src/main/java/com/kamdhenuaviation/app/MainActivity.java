package com.kamdhenuaviation.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Registered before super so the bridge picks it up as it builds the
        // WebView; a plugin registered afterwards is invisible to the app.
        registerPlugin(FaceScannerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
