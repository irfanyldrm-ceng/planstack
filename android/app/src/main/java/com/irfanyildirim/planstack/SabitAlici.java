package com.irfanyildirim.planstack;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Bildirim silinince, gün değişince, telefon açılınca ve uygulama güncellenince sabit listeyi ve widget'ı yeniler. */
public class SabitAlici extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        SabitBildirim.goster(context.getApplicationContext());
        PlanWidget.ciz(context.getApplicationContext());
    }
}
