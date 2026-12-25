package expo.modules.smsconsent

import android.app.Activity
import android.content.BroadcastReceiver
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
 * GİB onay SMS'ini Google SMS User Consent API ile yakalar.
 *
 * start() çağrılınca 5 dakika boyunca gelen ilk "kod içeren" SMS beklenir.
 * SMS gelince Android kullanıcıya "Bu mesajı okusun mu?" diye sorar; izin
 * verilirse mesajın metni "onSms" olayıyla JS'e iletilir. Uygulama SMS okuma
 * izni istemez; yalnızca kullanıcının onayladığı tek mesajı görür.
 */
class SmsConsentModule : Module() {
  private var receiver: BroadcastReceiver? = null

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
