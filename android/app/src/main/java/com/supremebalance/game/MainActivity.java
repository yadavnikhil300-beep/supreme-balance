package com.supremebalance.game;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    // Back on the home screen quits fully: the app also leaves the recent apps list.
    @Override
    public void finish() {
        finishAndRemoveTask();
    }
}
