package com.misamoal.wordtrainer;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GoogleSignInPlugin.class);
        super.onCreate(savedInstanceState);
        // White clock and icons over the app's bright background, also when the phone is in light mode.
        SystemBarStyle white = SystemBarStyle.dark(Color.TRANSPARENT);
        EdgeToEdge.enable(this, white, white);
    }
}
