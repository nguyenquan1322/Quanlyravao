#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <MFRC522.h>
#include <time.h>

/* ===== WIFI ===== */
#define WIFI_SSID     "CHIEN_tq_1_5G"
#define WIFI_PASSWORD "Chiendeptrai1"

/* ===== FIREBASE ===== */
#define FIREBASE_URL "https://quanlyravao-986df-default-rtdb.firebaseio.com"

/* ===== RFID ===== */
#define RFID_SS_PIN   5
#define RFID_RST_PIN  27

/* ===== RELAY ===== */
#define RELAY_PIN 26

/* ===== LED REGISTER ===== */
#define LED_REGISTER_PIN 12

/* ===== CACHE ===== */
#define MAX_CARDS 50

MFRC522 rfid(RFID_SS_PIN, RFID_RST_PIN);

/* Card cache */
String cardList[MAX_CARDS];
int cardCount = 0;

/* Request flags */
bool requestRegister = false;
bool requestDelete   = false;

/* Timing */
unsigned long lastRequestPollMs = 0;
unsigned long relayOnMs = 0;
bool relayActive = false;

/* ===== TIME (VN) ===== */
const char* ntpServer = "pool.ntp.org";
const long  gmtOffset_sec = 7 * 3600;
const int   daylightOffset_sec = 0;

/* ========================================================= */
void connectWiFi() {
  Serial.print("[WIFI] Connecting");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(300);
  }
  Serial.println("\n[WIFI] Connected");
  Serial.print("[WIFI] IP: ");
  Serial.println(WiFi.localIP());
}

/* ========================================================= */
String firebaseGet(const String& path) {
  HTTPClient http;
  String url = FIREBASE_URL + path;

  Serial.print("[HTTP][GET] ");
  Serial.println(url);

  http.begin(url);
  int code = http.GET();
  String res = (code == 200) ? http.getString() : "";

  Serial.print("[HTTP][GET] code=");
  Serial.println(code);

  http.end();
  return res;
}

/* ========================================================= */
void firebasePut(const String& path, const String& payload) {
  HTTPClient http;
  String url = FIREBASE_URL + path;

  Serial.print("[HTTP][PUT] ");
  Serial.print(url);
  Serial.print(" -> ");
  Serial.println(payload);

  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  int code = http.PUT(payload);

  Serial.print("[HTTP][PUT] code=");
  Serial.println(code);

  http.end();
}

/* ========================================================= */
void loadCardList() {
  Serial.println("[CACHE] Loading card list");

  String json = firebaseGet("/rfid_cards.json");
  if (json == "") {
    Serial.println("[CACHE] Empty list");
    return;
  }

  DynamicJsonDocument doc(2048);
  if (deserializeJson(doc, json)) {
    Serial.println("[JSON] Parse error");
    return;
  }

  cardCount = 0;
  for (JsonPair kv : doc.as<JsonObject>()) {
    if (cardCount < MAX_CARDS) {
      cardList[cardCount++] = kv.key().c_str();
      Serial.print("[CACHE] + ");
      Serial.println(cardList[cardCount - 1]);
    }
  }

  Serial.print("[CACHE] Total: ");
  Serial.println(cardCount);
}

/* ========================================================= */
bool isAuthorized(const String& uid) {
  for (int i = 0; i < cardCount; i++) {
    if (cardList[i] == uid) return true;
  }
  return false;
}

/* ========================================================= */
String readUID() {
  if (!rfid.PICC_IsNewCardPresent()) return "";
  if (!rfid.PICC_ReadCardSerial()) return "";

  String uid;
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();

  Serial.print("[RFID] UID: ");
  Serial.println(uid);

  return uid;
}

/* ========================================================= */
void relayTrigger() {
  Serial.println("[RELAY] ON");
  digitalWrite(RELAY_PIN, HIGH);
  relayActive = true;
  relayOnMs = millis();
}

void relayUpdate() {
  if (relayActive && millis() - relayOnMs >= 3000) {
    digitalWrite(RELAY_PIN, LOW);
    relayActive = false;
    Serial.println("[RELAY] OFF");
  }
}

/* ========================================================= */
void pollRequests() {
  Serial.println("[REQUEST] Poll");

  requestRegister = (firebaseGet("/request/register.json") == "true");
  requestDelete   = (firebaseGet("/request/delete.json") == "true");

  Serial.print("[REQUEST] register=");
  Serial.print(requestRegister);
  Serial.print(" delete=");
  Serial.println(requestDelete);
}

/* =========================================================
 * ACCESS LOG – CHỈ KHI QUẸT ĐÚNG
 * ========================================================= */
void pushAccessLog(const String& uid) {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("[TIME] Failed");
    return;
  }

  char timeStr[20];
  char keyStr[25];

  strftime(timeStr, sizeof(timeStr), "%Y-%m-%d %H:%M:%S", &timeinfo);
  strftime(keyStr, sizeof(keyStr), "%Y-%m-%d_%H-%M-%S", &timeinfo);

  DynamicJsonDocument doc(128);
  doc["uid"]  = uid;
  doc["time"] = timeStr;

  String payload;
  serializeJson(doc, payload);

  Serial.print("[ACCESS_LOG] ");
  Serial.print(uid);
  Serial.print(" @ ");
  Serial.println(timeStr);

  firebasePut("/access_logs/" + String(keyStr) + ".json", payload);
}

/* ========================================================= */
void setup() {
  Serial.begin(115200);
  Serial.println("\n===== ESP32 RFID SYSTEM =====");

  pinMode(RELAY_PIN, OUTPUT);
  pinMode(LED_REGISTER_PIN, OUTPUT);

  digitalWrite(RELAY_PIN, LOW);
  digitalWrite(LED_REGISTER_PIN, LOW);

  SPI.begin(18, 19, 23, RFID_SS_PIN);
  rfid.PCD_Init();
  rfid.PCD_AntennaOn();

  connectWiFi();
  configTime(gmtOffset_sec, daylightOffset_sec, ntpServer);

  loadCardList();
}

/* ========================================================= */
void loop() {
  relayUpdate();

  if (millis() - lastRequestPollMs >= 1000) {
    pollRequests();
    lastRequestPollMs = millis();
  }

  /* DELETE MODE */
  if (requestDelete) {
    Serial.println("[MODE] DELETE");
    loadCardList();
    firebasePut("/request/delete.json", "false");
    requestDelete = false;
  }

  /* REGISTER MODE */
  if (requestRegister) {
    Serial.println("[MODE] REGISTER");
    digitalWrite(LED_REGISTER_PIN, HIGH);

    String uid = readUID();
    if (uid != "") {
      if (!isAuthorized(uid) && cardCount < MAX_CARDS) {
        cardList[cardCount++] = uid;
        firebasePut("/rfid_cards/" + uid + ".json", "true");
        firebasePut("/request/register.json", "false");
        requestRegister = false;
        Serial.println("[REGISTER] Added new card");
      } else {
        Serial.println("[REGISTER] Exists / Full");
      }
    }
    return;
  }

  /* NORMAL MODE */
  digitalWrite(LED_REGISTER_PIN, LOW);

  String uid = readUID();
  if (uid != "") {
    if (isAuthorized(uid)) {
      Serial.println("[ACCESS] GRANTED");
      pushAccessLog(uid);
      if (!relayActive) relayTrigger();
    } else {
      Serial.println("[ACCESS] DENIED");
    }
  }
}
