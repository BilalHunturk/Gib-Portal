package expo.modules.smsconsent

import android.Manifest
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.pm.PackageManager
import android.provider.Telephony
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.core.content.ContextCompat
import androidx.core.os.BundleCompat
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Status
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * GİB onay SMS'ini yakalar. İki yol vardır:
 *
 * 1. SMS izni verilmişse (RECEIVE_SMS/READ_SMS) gelen SMS doğrudan okunur;
 *    kullanıcıya hiçbir şey sorulmaz (startReceiver, readRecent).
 * 2. İzin yoksa Google SMS User Consent API kullanılır (start):
 *
 * start() çağrılınca 5 dakika boyunca gelen ilk "kod içeren" SMS beklenir.
 * SMS gelince Android kullanıcıya "Bu mesajı okusun mu?" diye sorar; izin
 * verilirse mesajın metni "onSms" olayıyla JS'e iletilir. Uygulama SMS okuma
 * izni istemez; yalnızca kullanıcının onayladığı tek mesajı görür.
 */
class SmsConsentModule : Module() {
  private var receiver: BroadcastReceiver? = null
  private var smsReceiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("SmsConsent")

    Events("onSms", "onStatus")

    AsyncFunction("start") { sender: String?, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      stopListening()
      val r = createReceiver()
      ContextCompat.registerReceiver(
        context,
        r,
        IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION),
        SmsRetriever.SEND_PERMISSION,
        null,
        ContextCompat.RECEIVER_EXPORTED
      )
      receiver = r
      SmsRetriever.getClient(context)
        .startSmsUserConsent(sender)
        .addOnSuccessListener { promise.resolve(true) }
        .addOnFailureListener {
          // Ör. Google Play Hizmetleri yok: otomatik doldurma kapalı, Yapıştır çalışır.
          stopListening()
          promise.resolve(false)
        }
    }

    Function("stop") {
      stopListening()
      stopSmsReceiver()
    }

    // SMS izni varsa gelen her SMS "onSms" ile JS'e iletilir; GİB mesajı
    // olup olmadığına JS karar verir. İzin yoksa false döner.
    Function("startReceiver") {
      val context = appContext.reactContext ?: return@Function false
      if (!granted(Manifest.permission.RECEIVE_SMS)) return@Function false
      stopSmsReceiver()
      val r = object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
          if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
          val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
          val body = parts.joinToString("") { it.messageBody ?: "" }
          if (body.isNotEmpty()) sendEvent("onSms", mapOf("message" to body))
        }
      }
      // Yalnızca BROADCAST_SMS iznine sahip sistem gönderebilir.
      ContextCompat.registerReceiver(
        context,
        r,
        IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION),
        Manifest.permission.BROADCAST_SMS,
        null,
        ContextCompat.RECEIVER_EXPORTED
      )
      smsReceiver = r
      true
    }

    // Gelen kutusundaki, verilen andan sonraki SMS'ler (yeniden eskiye).
    // Kullanıcı uygulamadan çıkıp dönerse gelmiş kodu bulmak için.
    AsyncFunction("readRecent") { sinceMs: Double ->
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<String>()
      if (!granted(Manifest.permission.READ_SMS)) return@AsyncFunction emptyList<String>()
      val bodies = mutableListOf<String>()
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms.BODY),
        "${Telephony.Sms.DATE} >= ?",
        arrayOf(sinceMs.toLong().toString()),
        "${Telephony.Sms.DATE} DESC"
      )?.use { cursor ->
        while (cursor.moveToNext() && bodies.size < 20) {
          cursor.getString(0)?.let { bodies.add(it) }
        }
      }
      bodies
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      if (payload.resultCode == Activity.RESULT_OK) {
        val message = payload.data?.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE) ?: ""
        sendEvent("onSms", mapOf("message" to message))
      } else {
        sendEvent("onStatus", mapOf("status" to "denied"))
      }
    }

    OnDestroy {
      stopListening()
      stopSmsReceiver()
    }
  }

  private fun createReceiver() = object : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
      if (intent.action != SmsRetriever.SMS_RETRIEVED_ACTION) return
      val extras = intent.extras ?: return
      val status = BundleCompat.getParcelable(extras, SmsRetriever.EXTRA_STATUS, Status::class.java)
      when (status?.statusCode) {
        CommonStatusCodes.SUCCESS -> {
          // Bir dinleme tek mesaj içindir; JS gerekirse yeniden başlatır.
          stopListening()
          val consent = BundleCompat.getParcelable(
            extras, SmsRetriever.EXTRA_CONSENT_INTENT, Intent::class.java
          ) ?: return
          val activity = appContext.currentActivity
          if (activity == null) {
            sendEvent("onStatus", mapOf("status" to "no_activity"))
            return
          }
          // Güvenlik: yalnızca Google Play Hizmetleri'nin onay ekranı açılır,
          // URI izni taşıyan bir intent kabul edilmez.
          val target = consent.resolveActivity(activity.packageManager)
          val grantsUri = consent.flags and
            (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0
          if (target?.packageName != "com.google.android.gms" || grantsUri) {
            sendEvent("onStatus", mapOf("status" to "rejected_intent"))
            return
          }
          try {
            activity.startActivityForResult(consent, REQUEST_CODE)
          } catch (e: Exception) {
            sendEvent("onStatus", mapOf("status" to "error", "message" to (e.message ?: "")))
          }
        }
        CommonStatusCodes.TIMEOUT -> {
          stopListening()
          sendEvent("onStatus", mapOf("status" to "timeout"))
        }
      }
    }
  }

  private fun granted(permission: String): Boolean {
    val context = appContext.reactContext ?: return false
    return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
  }

  private fun stopSmsReceiver() {
    val r = smsReceiver ?: return
    smsReceiver = null
    try {
      appContext.reactContext?.unregisterReceiver(r)
    } catch (_: IllegalArgumentException) {
      // Zaten kaldırılmış.
    }
  }

  private fun stopListening() {
    val r = receiver ?: return
    receiver = null
    try {
      appContext.reactContext?.unregisterReceiver(r)
    } catch (_: IllegalArgumentException) {
      // Zaten kaldırılmış.
    }
  }

  companion object {
    private const val REQUEST_CODE = 46021
  }
}
