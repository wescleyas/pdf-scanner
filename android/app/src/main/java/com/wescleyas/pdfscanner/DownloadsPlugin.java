package com.wescleyas.pdfscanner;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.annotation.RequiresApi;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Grava o arquivo em Downloads/PDF&Scanner, onde qualquer app do aparelho o encontra.
 * Android 10+ usa MediaStore (sem permissão); versões anteriores gravam direto na pasta pública.
 */
@CapacitorPlugin(
    name = "PdfDownloads",
    permissions = {
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class DownloadsPlugin extends Plugin {
    private static final String FOLDER = "PDF&Scanner";

    @PluginMethod
    public void save(PluginCall call) {
        String name = safeName(call.getString("name", "documento"));
        String data = call.getString("data");
        String mime = call.getString("mime", "application/octet-stream");
        if (data == null || data.isEmpty()) {
            call.reject("Arquivo vazio.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermission");
            return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            String path = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? saveWithMediaStore(name, mime, bytes)
                : saveInPublicDownloads(name, mime, bytes);
            JSObject result = new JSObject();
            result.put("path", path);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Não foi possível salvar em Downloads.", error);
        }
    }

    @PermissionCallback
    private void storagePermission(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) save(call);
        else call.reject("Permissão negada para salvar em Downloads.");
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private String saveWithMediaStore(String name, String mime, byte[] bytes) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        String relative = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER;
        String unique = uniqueName(resolver, name, relative);
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, unique);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("MediaStore recusou o arquivo.");
        try (OutputStream stream = resolver.openOutputStream(uri)) {
            if (stream == null) throw new IOException("Sem acesso ao arquivo.");
            stream.write(bytes);
        }
        ContentValues ready = new ContentValues();
        ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, ready, null, null);
        return "Download/" + FOLDER + "/" + unique;
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private String uniqueName(ContentResolver resolver, String name, String relative) {
        String base = name.replaceAll("(?i)\\.([a-z0-9]{2,5})$", "");
        String extension = name.substring(base.length());
        String candidate = name;
        for (int index = 1; index < 200 && exists(resolver, candidate, relative); index++) {
            candidate = base + " (" + index + ")" + extension;
        }
        return candidate;
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private boolean exists(ContentResolver resolver, String name, String relative) {
        String[] projection = { MediaStore.MediaColumns._ID };
        String selection = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor cursor = resolver.query(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            projection,
            selection,
            new String[] { relative, name },
            null
        )) {
            return cursor != null && cursor.moveToFirst();
        } catch (Exception error) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private String saveInPublicDownloads(String name, String mime, byte[] bytes) throws IOException {
        File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER);
        if (!folder.exists() && !folder.mkdirs()) throw new IOException("Não foi possível criar a pasta.");
        File target = uniqueFile(folder, name);
        try (FileOutputStream stream = new FileOutputStream(target)) {
            stream.write(bytes);
        }
        MediaScannerConnection.scanFile(
            getContext(),
            new String[] { target.getAbsolutePath() },
            new String[] { mime },
            null
        );
        return "Download/" + FOLDER + "/" + target.getName();
    }

    private File uniqueFile(File folder, String name) {
        String base = name.replaceAll("(?i)\\.([a-z0-9]{2,5})$", "");
        String extension = name.substring(base.length());
        File candidate = new File(folder, name);
        for (int index = 1; index < 200 && candidate.exists(); index++) {
            candidate = new File(folder, base + " (" + index + ")" + extension);
        }
        return candidate;
    }

    /** Never lets the provider decide the path: only a plain file name survives. */
    private String safeName(String raw) {
        String name = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_").trim();
        if (name.isEmpty()) name = "documento";
        return name;
    }
}
