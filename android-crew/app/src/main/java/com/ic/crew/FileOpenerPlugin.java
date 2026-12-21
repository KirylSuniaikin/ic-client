package com.ic.crew;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Opens a file the web page downloaded (a salary slip, a report). A WebView cannot save a blob, so
 * the bytes come here and go to the phone's own viewer. The file stays in the private cache.
 */
@CapacitorPlugin(name = "FileOpener")
public class FileOpenerPlugin extends Plugin {

    private static final String FOLDER = "opened-files";

    @PluginMethod
    public void open(PluginCall call) {
        String data = call.getString("data");
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        if (data == null || filename == null) {
            call.reject("data and filename are required");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", write(data, filename));
            show(uri, mimeType);
            call.resolve();
        } catch (IOException | IllegalArgumentException | ActivityNotFoundException e) {
            call.reject("Could not open the file", e);
        }
    }

    private File write(String data, String filename) throws IOException {
        File folder = new File(getContext().getCacheDir(), FOLDER);
        if (!folder.isDirectory() && !folder.mkdirs()) {
            throw new IOException("Could not create the cache folder");
        }
        // Slips are personal: keep only the one being opened.
        File[] previous = folder.listFiles();
        if (previous != null) {
            for (File old : previous) {
                old.delete();
            }
        }
        // The name comes from a response header, so it must not be able to leave the folder.
        String safeName = filename.replaceAll("[^\\p{L}\\p{N}._ -]", "_");
        File file = new File(folder, safeName.startsWith(".") ? "_" + safeName : safeName);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(Base64.decode(data, Base64.DEFAULT));
        }
        return file;
    }

    private void show(Uri uri, String mimeType) {
        Intent view = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, mimeType)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(view);
        } catch (ActivityNotFoundException noViewer) {
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(mimeType)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, null));
        }
    }
}
