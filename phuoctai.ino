#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <MFRC522.h>

/* ===== WIFI ===== */
#define WIFI_SSID     "YOUR_WIFI"
#define WIFI_PASSWORD "YOUR_PASSWORD"

/* ===== FIREBASE ===== */
#define FIREBASE_URL "https://your-project-default-rtdb.firebaseio.com"

/* ===== RFID ===== */
#define RFID_SS_PIN   5
#define RFID_RST_PIN  27

/* ===== RELAY ===== */
#define RELAY_PIN 26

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

/* ===== WIFI ===== */
void connectWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {}
}

/* ===== HTTP GET ===== */
String firebaseGet(const String& path) {
  HTTPClient http;
  http.begin(FIREBASE_URL + path);
  int code = http.GET();
  String res = (code == 200) ? http.getString() : "";
  http.end();
  return res;
}

/* ===== HTTP PUT ===== */
void firebasePut(const String& path, const String& payload) {
  HTTPClient http;
  http.begin(FIREBASE_URL + path);
  http.addHeader("Content-Type", "application/json");
  http.PUT(payload);
  http.end();
}

/* ===== LOAD CARD LIST ===== */
void loadCardList() {
  String json = firebaseGet("/rfid_cards.json");
  if (json == "") return;

  DynamicJsonDocument doc(2048);
  deserializeJson(doc, json);

  cardCount = 0;
  for (JsonPair kv : doc.as<JsonObject>()) {
    if (cardCount < MAX_CARDS) {
      cardList[cardCount++] = kv.key().c_str();
    }
  }
}

/* ===== AUTH CHECK ===== */
bool isAuthorized(const String& uid) {
  for (int i = 0; i < cardCount; i++) {
    if (cardList[i] == uid) return true;
  }
  return false;
}

/* ===== RFID READ ===== */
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
  return uid;
}

/* ===== RELAY (NON-BLOCKING) ===== */
void relayTrigger() {
  digitalWrite(RELAY_PIN, HIGH);
  relayActive = true;
  relayOnMs = millis();
}

void relayUpdate() {
  if (relayActive && millis() - relayOnMs >= 3000) {
    digitalWrite(RELAY_PIN, LOW);
    relayActive = false;
  }
}

/* ===== REQUEST CHECK ===== */
void pollRequests() {
  String r = firebaseGet("/request/register.json");
  String d = firebaseGet("/request/delete.json");

  requestRegister = (r == "true");
  requestDelete   = (d == "true");
}

/* ===== SETUP ===== */
void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);

  SPI.begin();
  rfid.PCD_Init();

  connectWiFi();
  loadCardList();
}

/* ===== LOOP ===== */
void loop() {
  relayUpdate();

  /* Poll request mỗi 1s */
  if (millis() - lastRequestPollMs >= 1000) {
    pollRequests();
    lastRequestPollMs = millis();
  }

  /* DELETE */
  if (requestDelete) {
    loadCardList();
    firebasePut("/request/delete.json", "false");
    requestDelete = false;
  }

  /* REGISTER */
  if (requestRegister) {
    String uid = readUID();
    if (uid != "" && !isAuthorized(uid) && cardCount < MAX_CARDS) {
      cardList[cardCount++] = uid;
      firebasePut("/rfid_cards/" + uid + ".json", "true");
      firebasePut("/request/register.json", "false");
      requestRegister = false;
    }
    return;
  }

  /* NORMAL SCAN */
  String uid = readUID();
  if (uid != "" && isAuthorized(uid) && !relayActive) {
    relayTrigger();
  }
}
