package com.cohr.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must be registered before super.onCreate builds the bridge and loads the site.
        registerPlugin(GoogleSignInBridge.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
