import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

/** Uzun kenar, piksel. Logo ve kaşe her imzalı formun kopyasında saklandığı için küçük tutulur. */
const MAX_SIDE = 480;
const TIMEOUT_MS = 15000;

function page(src: string): string {
  // Fotoğraf JPEG kalır; PNG'nin saydam zemini korunur.
  const type = src.startsWith("data:image/jp") ? "image/jpeg" : "image/png";
  return `<!doctype html><html><body><script>
var send=function(x){window.ReactNativeWebView.postMessage(x)};
var i=new Image();
i.onerror=function(){send("")};
i.onload=function(){try{
  var k=Math.min(1,${MAX_SIDE}/Math.max(i.width,i.height)),c=document.createElement("canvas");
  c.width=Math.max(1,Math.round(i.width*k));c.height=Math.max(1,Math.round(i.height*k));
  c.getContext("2d").drawImage(i,0,0,c.width,c.height);
  send(c.toDataURL("${type}",.88));
}catch(e){send("")}};
i.src=${JSON.stringify(src)};
</script></body></html>`;
}

type Props = {
  /** Seçilen görsel (data URL). */
  src: string;
  /** Küçültülmüş görsel; okunamadıysa null. Bir kez çağrılır. */
  onDone: (dataUrl: string | null) => void;
};

/** Seçilen görseli görünmeyen bir sayfada küçültür (ek paket gerektirmez). */
export function ImageShrinker({ src, onDone }: Props) {
  const finished = useRef(false);
  const finish = (result: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(result);
  };
  const latest = useRef(finish);
  latest.current = finish;

  useEffect(() => {
    const timer = setTimeout(() => latest.current(null), TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} pointerEvents="none">
      <WebView
        originWhitelist={["*"]}
        source={{ html: page(src) }}
        onMessage={({ nativeEvent: { data } }) => finish(data.startsWith("data:image/") ? data : null)}
        onError={() => finish(null)}
      />
    </View>
  );
}
