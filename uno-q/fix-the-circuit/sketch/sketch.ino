// Draws the Fix the Circuit! game state on the UNO Q LED matrix.
// The Python side (python/main.py) answers get_state with "<state>:<seq>:<lives>".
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

void blinkFrame(const uint32_t* frame, int times, int onMs, int offMs) {
  for (int i = 0; i < times; i++) {
    matrixWrite(frame);
    delay(onMs);
    matrixWrite(FRAME_BLANK);
    delay(offMs);
  }
}

// Wrong answer: cross blinks, then the remaining lives stay on screen.
void showWrong(int lives) {
  blinkFrame(FRAME_CROSS, 3, 180, 120);
  matrixWrite(FRAME_CROSS);
  delay(400);
  matrixWrite(LIVES_FRAMES[lives]);
}

// Game over: the last fuse pops (expanding rings twice), then a dead face.
void showGameOver() {
  blinkFrame(FRAME_LIVES_0, 2, 250, 150);
  for (int r = 0; r < 2; r++) {
    for (int i = 0; i < BURST_FRAME_COUNT; i++) {
      matrixWrite(BURST_FRAMES[i]);
      delay(70);
    }
  }
  matrixWrite(FRAME_BLANK);
  delay(250);
  blinkFrame(FRAME_DEAD, 2, 300, 200);
  matrixWrite(FRAME_DEAD);
}

// Splits "<state>:<seq>:<lives>"; missing parts keep their defaults.
void parseState(const String& value, String& state, long& seq, int& lives) {
  int first = value.indexOf(':');
  int second = first >= 0 ? value.indexOf(':', first + 1) : -1;
  state = first >= 0 ? value.substring(0, first) : value;
  seq = first >= 0 ? value.substring(first + 1, second >= 0 ? second : value.length()).toInt() : 0;
  lives = second >= 0 ? value.substring(second + 1).toInt() : 3;
  if (lives < 0) lives = 0;
  if (lives > 3) lives = 3;
}

void loop() {
  String value;
  bool ok = Bridge.call("get_state", 0).result(value);
  if (!ok) {
    delay(300);
    return;
  }

  String state;
  long seq;
  int lives;
  parseState(value, state, seq, lives);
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
      showWrong(lives);
    } else if (state == "gameover") {
      showGameOver();
    } else if (state == "fault") {
      matrixWrite(FACE_LIVES_FRAMES[lives]);
    } else {
      matrixWrite(FRAME_IDLE);
    }
  }
  delay(200);
}
