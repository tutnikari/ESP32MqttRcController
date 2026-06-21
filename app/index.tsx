import Slider from "@react-native-community/slider";
import { useFocusEffect } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { mqttHelper, TOPIC_CONTROL } from "../lib/mqtt";

// ──────────────────────────────────────────────
//  COMMANDS
// ──────────────────────────────────────────────
const CMD_FORWARD = "F";
const CMD_BACKWARD = "B";
const CMD_LEFT = "L";
const CMD_RIGHT = "R";
const CMD_STOP = "S";
const CMD_FRONT_ON = "W";
const CMD_FRONT_OFF = "w";
const CMD_BACK_ON = "U";
const CMD_BACK_OFF = "u";
const CMD_HORN_ON = "V";
const CMD_HORN_OFF = "v";
const CMD_EXTRA_ON = "X";
const CMD_EXTRA_OFF = "x";
const CMD_SPEED_100 = "q";

// ──────────────────────────────────────────────
//  COLORS
// ──────────────────────────────────────────────
const colorBg = "#151515";
const colorBorder = "#333333";
const colorTextMuted = "#888888";
const colorTextWhite = "#FFFFFF";
const colorAccentBlue = "#3B82F6";

type Dir = "forward" | "backward" | "left" | "right";

// ──────────────────────────────────────────────
//  SCREEN
// ──────────────────────────────────────────────
export default function ControllerScreen() {
  const [isConnected, setIsConnected] = useState(false);
  const [isDepanOn, setIsDepanOn] = useState(false);
  const [isBelakangOn, setIsBelakangOn] = useState(false);
  const [isLinefollowerOn, setIsLinefollowerOn] = useState(false);
  const [speed, setSpeed] = useState(5);

  // Visual highlight state (triggers re-render for button animation)
  const [pressedMaju, setPressedMaju] = useState(false);
  const [pressedMundur, setPressedMundur] = useState(false);
  const [pressedKiri, setPressedKiri] = useState(false);
  const [pressedKanan, setPressedKanan] = useState(false);

  // Logical move state – mutated directly, no re-render
  const moveState = useRef<Record<Dir, boolean>>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  // Full vehicle JSON payload
  const vehicleState = useRef({
    arah_gerak: CMD_STOP,
    arah_belok: CMD_STOP,
    speed: "5",
    klakson: "v",
    lf_mode: "x",
    lampu_belakang: "u",
    lampu_polisi: "w",
    emergency: "S",
  });

  const sendCommand = (updates: Partial<typeof vehicleState.current>) => {
    vehicleState.current = { ...vehicleState.current, ...updates };
    if (mqttHelper.isConnected) {
      mqttHelper.publish(TOPIC_CONTROL, JSON.stringify(vehicleState.current));
    }
  };

  const flushMove = () => {
    const { forward, backward, left, right } = moveState.current;
    sendCommand({
      arah_gerak: forward ? CMD_FORWARD : backward ? CMD_BACKWARD : CMD_STOP,
      arah_belok: left ? CMD_LEFT : right ? CMD_RIGHT : CMD_STOP,
    });
  };

  // ──────────────────────────────────────────────
  //  SINGLE RESPONDER on main content area
  //  Maps each touch to a button via layout refs
  // ──────────────────────────────────────────────
  const mainRef = useRef<View>(null);
  // Absolute layout of the main View, captured via measure()
  const mainLayout = useRef({ pageX: 0, pageY: 0, width: 0, height: 0 });
  // Per-touch: which Dir is it pressing?
  const touchMap = useRef<Map<number, Dir | null>>(new Map());

  const measureMain = () => {
    mainRef.current?.measure((x, y, w, h, px, py) => {
      mainLayout.current = { pageX: px, pageY: py, width: w, height: h };
    });
  };

  /**
   * Determine which button a touch point belongs to.
   * Left 30% of main → MAJU (top half) or MUNDUR (bottom half).
   * Right 30% of main → KIRI (left half) or KANAN (right half).
   * Center 40% → null (slider / toggles area).
   */
  const getDir = (pageX: number, pageY: number): Dir | null => {
    const { pageX: ox, pageY: oy, width, height } = mainLayout.current;
    const relX = pageX - ox;
    const relY = pageY - oy;
    if (relX < 0 || relX > width || relY < 0 || relY > height) return null;

    const leftZoneW = width * 0.32;
    const rightZoneX = width * 0.68;

    if (relX <= leftZoneW) {
      return relY < height / 2 ? "forward" : "backward";
    }
    if (relX >= rightZoneX) {
      return relX - rightZoneX < (width - rightZoneX) / 2 ? "left" : "right";
    }
    return null;
  };

  const applyMoveState = () => {
    const s = moveState.current;
    setPressedMaju(s.forward);
    setPressedMundur(s.backward);
    setPressedKiri(s.left);
    setPressedKanan(s.right);
    flushMove();
  };

  // Grant/Move: add or update touches
  const onTouchEvent = (evt: any) => {
    const { changedTouches } = evt.nativeEvent;
    for (const t of changedTouches) {
      const id = t.identifier as number;
      const dir = getDir(t.pageX, t.pageY);

      // Release old direction for this finger if it moved zones
      const prev = touchMap.current.get(id);
      if (prev && prev !== dir) moveState.current[prev] = false;

      touchMap.current.set(id, dir);
      if (dir) moveState.current[dir] = true;
    }
    applyMoveState();
  };

  // Release: only the finger(s) in changedTouches are lifted
  const onTouchRelease = (evt: any) => {
    const { changedTouches } = evt.nativeEvent;
    for (const t of changedTouches) {
      const id = t.identifier as number;
      const prev = touchMap.current.get(id);
      if (prev) moveState.current[prev] = false;
      touchMap.current.delete(id);
    }
    applyMoveState();
  };

  // Terminate: OS stole the responder — clear EVERYTHING
  const onTouchTerminate = () => {
    touchMap.current.clear();
    moveState.current = {
      forward: false,
      backward: false,
      left: false,
      right: false,
    };
    applyMoveState();
  };

  // ──────────────────────────────────────────────
  //  LIFECYCLE
  // ──────────────────────────────────────────────
  useFocusEffect(
    useCallback(() => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
      return () => {
        ScreenOrientation.unlockAsync();
      };
    }, []),
  );

  useEffect(() => {
    mqttHelper.onConnectionSuccessful = () => setIsConnected(true);
    mqttHelper.onConnectionFailed = () => setIsConnected(false);
    mqttHelper.onConnectionLost = () => setIsConnected(false);
    return () => mqttHelper.disconnect();
  }, []);

  const toggleConnect = () => {
    if (isConnected) mqttHelper.disconnect();
    else mqttHelper.connect();
  };

  const handleSpeedChange = (val: number) => {
    setSpeed(val);
    let speedStr = "0";
    if (val === 0) speedStr = "0";
    else if (val >= 1 && val <= 9) speedStr = String(val);
    else if (val === 10) speedStr = CMD_SPEED_100;
    sendCommand({ speed: speedStr });
  };

  // ──────────────────────────────────────────────
  //  SUB-COMPONENTS
  // ──────────────────────────────────────────────
  const TopButton = ({ label, onPress, isActive, customColor }: any) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.topBtn,
        isActive && {
          backgroundColor: customColor || "#222",
          borderColor: customColor || "#555",
        },
        pressed && !isActive && { backgroundColor: "#222" },
      ]}
    >
      <Text style={styles.topBtnText}>{label}</Text>
    </Pressable>
  );

  const CenterButton = ({
    label,
    icon,
    onPress,
    isActive,
    isMomentary,
    onPressIn,
    onPressOut,
  }: any) => {
    const [btnPressed, setBtnPressed] = useState(false);
    const active = isMomentary ? btnPressed : isActive;
    return (
      <Pressable
        onPress={!isMomentary ? onPress : undefined}
        onPressIn={
          isMomentary
            ? () => {
                setBtnPressed(true);
                if (onPressIn) onPressIn();
              }
            : undefined
        }
        onPressOut={
          isMomentary
            ? () => {
                setBtnPressed(false);
                if (onPressOut) onPressOut();
              }
            : undefined
        }
        style={[styles.centerBtn, active && styles.centerBtnActive]}
      >
        <Text style={styles.centerBtnText}>
          {icon} {label}
        </Text>
      </Pressable>
    );
  };

  // ──────────────────────────────────────────────
  //  RENDER
  // ──────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar hidden />

      {/* ── HEADER ── */}
      <View style={styles.header}>
        <TopButton
          label="DEPAN"
          isActive={isDepanOn}
          customColor="#8B5CF6"
          onPress={() => {
            const next = !isDepanOn;
            setIsDepanOn(next);
            sendCommand({ lampu_polisi: next ? CMD_FRONT_ON : CMD_FRONT_OFF });
          }}
        />
        <TopButton
          label="BELAKANG"
          isActive={isBelakangOn}
          customColor="#06B6D4"
          onPress={() => {
            const next = !isBelakangOn;
            setIsBelakangOn(next);
            sendCommand({ lampu_belakang: next ? CMD_BACK_ON : CMD_BACK_OFF });
          }}
        />
        <View style={styles.topBtn}>
          <Text style={styles.topBtnText}>
            <Text style={{ color: isConnected ? "#34D399" : "#888" }}>●</Text>{" "}
            KOCEPPP
          </Text>
        </View>
        <TopButton
          label={isConnected ? "DISCONNECT" : "CONNECT"}
          isActive={true}
          customColor={isConnected ? "#EF4444" : "#10B981"}
          onPress={toggleConnect}
        />
      </View>

      {/* ── MAIN (single Responder for all touch events) ── */}
      <View
        ref={mainRef}
        style={styles.main}
        onLayout={measureMain}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          measureMain();
          onTouchEvent(e);
        }}
        onResponderMove={(e) => onTouchEvent(e)}
        onResponderRelease={(e) => onTouchRelease(e)}
        onResponderTerminate={() => onTouchTerminate()}
      >
        {/* ── LEFT: MAJU / MUNDUR ── */}
        <View style={styles.sideCol} pointerEvents="none">
          <View style={styles.dpadVertical}>
            <View style={[styles.dpadBtn, pressedMaju && styles.dpadBtnActive]}>
              <Text style={styles.dpadIcon}>▲</Text>
              <Text style={styles.dpadText}>MAJU</Text>
            </View>
            <View style={{ height: 14 }} />
            <View
              style={[styles.dpadBtn, pressedMundur && styles.dpadBtnActive]}
            >
              <Text style={styles.dpadIcon}>▼</Text>
              <Text style={styles.dpadText}>MUNDUR</Text>
            </View>
          </View>
          <Text style={styles.subText}>ARAH GERAK</Text>
        </View>

        {/* ── CENTER: SPEED & TOGGLES ── */}
        <View style={styles.centerCol}>
          <Text style={styles.titleText}>kocepp</Text>
          <Text style={styles.subtitleText}>CONTROLLER</Text>
          <Text style={styles.speedVal}>{speed * 10}%</Text>
          <Text style={styles.speedLabel}>SPEED</Text>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={10}
            step={1}
            value={speed}
            onValueChange={handleSpeedChange}
            minimumTrackTintColor={colorAccentBlue}
            maximumTrackTintColor="#333333"
            thumbTintColor={colorAccentBlue}
          />
          <View style={styles.centerBtnRow}>
            <CenterButton
              label="KLAKSON"
              icon="🔔"
              isMomentary={true}
              onPressIn={() => sendCommand({ klakson: CMD_HORN_ON })}
              onPressOut={() => sendCommand({ klakson: CMD_HORN_OFF })}
            />
            <View style={{ width: 15 }} />
            <CenterButton
              label="LINEFOLLOWER"
              icon="↔"
              isActive={isLinefollowerOn}
              onPress={() => {
                const next = !isLinefollowerOn;
                setIsLinefollowerOn(next);
                sendCommand({ lf_mode: next ? CMD_EXTRA_ON : CMD_EXTRA_OFF });
              }}
            />
          </View>
        </View>

        {/* ── RIGHT: KIRI / KANAN ── */}
        <View style={styles.sideCol} pointerEvents="none">
          <View style={styles.dpadHorizontal}>
            <View style={[styles.dpadBtn, pressedKiri && styles.dpadBtnActive]}>
              <Text style={styles.dpadIcon}>◄</Text>
              <Text style={styles.dpadText}>KIRI</Text>
            </View>
            <View style={{ width: 14 }} />
            <View
              style={[styles.dpadBtn, pressedKanan && styles.dpadBtnActive]}
            >
              <Text style={styles.dpadIcon}>►</Text>
              <Text style={styles.dpadText}>KANAN</Text>
            </View>
          </View>
          <Text style={styles.subText}>ARAH BELOK</Text>
        </View>
      </View>

      {/* ── FOOTER ── */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          <Text style={{ color: isConnected ? colorAccentBlue : "#555" }}>
            ●
          </Text>{" "}
          {isConnected ? "Online" : "Offline"}
        </Text>
        <Text style={styles.footerText}>teknik otomasi</Text>
      </View>
    </SafeAreaView>
  );
}

// ──────────────────────────────────────────────
//  STYLES
// ──────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colorBg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 15,
  },
  topBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colorBorder,
    borderRadius: 8,
    paddingVertical: 12,
    marginHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  topBtnText: {
    color: colorTextWhite,
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  main: {
    flex: 1,
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  sideCol: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 20,
  },
  centerCol: {
    flex: 1.2,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 10,
  },

  dpadVertical: {
    flexDirection: "column",
    alignItems: "center",
    marginBottom: 12,
  },
  dpadHorizontal: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  dpadBtn: {
    width: 82,
    height: 82,
    borderWidth: 1,
    borderColor: "#333333",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1E1E1E",
  },
  dpadBtnActive: {
    backgroundColor: "#5A5A5A",
    borderColor: "#AAAAAA",
  },
  dpadIcon: { color: colorTextMuted, fontSize: 14, marginBottom: 4 },
  dpadText: {
    color: colorTextMuted,
    fontSize: 9,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  subText: {
    color: colorTextMuted,
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: "600",
  },

  titleText: { color: colorTextWhite, fontSize: 22, fontWeight: "bold" },
  subtitleText: {
    color: colorTextMuted,
    fontSize: 10,
    letterSpacing: 2,
    marginTop: 2,
    marginBottom: 20,
  },
  speedVal: { color: colorTextWhite, fontSize: 32, fontWeight: "bold" },
  speedLabel: {
    color: colorTextMuted,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 10,
  },
  slider: { width: "80%", height: 40, marginBottom: 20 },

  centerBtnRow: { flexDirection: "row", justifyContent: "center" },
  centerBtn: {
    borderWidth: 1,
    borderColor: colorBorder,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  centerBtnActive: { backgroundColor: "#222" },
  centerBtnText: {
    color: colorTextWhite,
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  footerText: { color: colorTextMuted, fontSize: 11 },
});
