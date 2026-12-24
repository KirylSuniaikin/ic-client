package com.ic.crew;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the web side whether this build has Firebase. Without google-services.json there is no
 * Firebase app, and the push plugin's register() throws on the plugin thread, which crashes the app.
 * The google-services Gradle plugin turns that file into the google_app_id string, so its presence
 * is the check, with no Firebase class needed here.
 */
@CapacitorPlugin(name = "CrewPush")
public class CrewPushPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject result = new JSObject();
        result.put("available", id != 0);
        call.resolve(result);
    }
}
