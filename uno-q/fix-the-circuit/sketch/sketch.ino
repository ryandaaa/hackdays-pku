// Draws the Fix the Circuit! game state on the UNO Q LED matrix.
// The Python side (python/main.py) answers get_state with "<state>:<seq>".
#include <Arduino_RouterBridge.h>

#include "frames.h"

extern "C" void matrixWrite(const uint32_t* buf);
extern "C" void matrixBegin();

String lastState = "";
long lastSeq = -1;
int loadingFrame = 0;

void setup() {
  matrixBegin();
  matrixWrite(FRAME_IDLE);
  Bridge.begin();
}

void blinkCross() {
  for (int i = 0; i < 3; i++) {
    matrixWrite(FRAME_CROSS);
    delay(180);
    matrixWrite(FRAME_BLANK);
    delay(120);
  }
  matrixWrite(FRAME_CROSS);
}

void loop() {
  String value;
  bool ok = Bridge.call("get_state", 0).result(value);
  if (!ok) {
    delay(300);
    return;
  }

  int sep = value.lastIndexOf(':');
  String state = sep >= 0 ? value.substring(0, sep) : value;
  long seq = sep >= 0 ? value.substring(sep + 1).toInt() : 0;
  bool changed = seq != lastSeq || state != lastState;
  lastSeq = seq;
  lastState = state;

  // Loading keeps animating until the next state arrives.
  if (state == "loading") {
    matrixWrite(LOADING_FRAMES[loadingFrame]);
    loadingFrame = (loadingFrame + 1) % LOADING_FRAME_COUNT;
    delay(90);
    return;
  }
  loadingFrame = 0;

  if (changed) {
    if (state == "fixed") {
      matrixWrite(FRAME_CHECK);
    } else if (state == "wrong") {
      blinkCross();
    } else if (state == "fault") {
      matrixWrite(FRAME_FACE);
    } else {
      matrixWrite(FRAME_IDLE);
    }
  }
  delay(200);
}
