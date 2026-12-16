package ro.glamora.sms;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsManager;

/** Android tells us here whether each SMS really left the phone; the result goes to the log in "SMS automate". */
public class SmsSent extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String to = i.getStringExtra("to");
        String what = i.getStringExtra("what");
        int code = getResultCode();
        String r;
        if (code == Activity.RESULT_OK) r = "✓ SMS plecat";
        else if (code == SmsManager.RESULT_ERROR_NO_SERVICE) r = "✕ SMS NEtrimis: telefonul nu are semnal";
        else if (code == SmsManager.RESULT_ERROR_RADIO_OFF) r = "✕ SMS NEtrimis: mod avion / rețea oprită";
        else if (code == SmsManager.RESULT_ERROR_NULL_PDU) r = "✕ SMS NEtrimis: mesaj invalid";
        else if (code == SmsManager.RESULT_ERROR_GENERIC_FAILURE) r = "✕ SMS NEtrimis: eroare de rețea / cartelă (verifică cartela SIM pentru SMS și creditul)";
        else r = "✕ SMS NEtrimis (cod " + code + ")";
        Sender.log(c, r + (what != null ? " · " + what : "") + (to != null ? " · " + to : ""));
    }
}
