import React, { useRef, useState } from 'react';
import { View, StyleSheet, PanResponder, LayoutChangeEvent } from 'react-native';

interface JoystickProps {
  onMove: (command: string) => void;
}

const C_BG_CENTER = '#1E1E1E';
const C_BG_EDGE = '#080808';
const C_OUTER_RING = '#2E2E2E';
const C_DEPTH_RING1 = '#252525';
const C_DEPTH_RING2 = '#1B1B1B';
const C_CROSS = '#161616';
const C_THUMB_MID = '#9A9A9A';

export default function Joystick({ onMove }: JoystickProps) {
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [thumbPos, setThumbPos] = useState({ x: 0, y: 0 });
  const lastCmdRef = useRef('S');

  const onLayout = (e: LayoutChangeEvent) => {
    setLayout({
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    });
  };

  const cx = layout.width / 2;
  const cy = layout.height / 2;
  const outerR = Math.min(layout.width, layout.height) / 2 * 0.72;
  const thumbR = outerR * 0.27;

  const calcCmd = (dx: number, dy: number, mag: number) => {
    if (mag < outerR * 0.18) return 'S';
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const n = (angle + 360.0) % 360.0;
    if (n >= 337.5 || n < 22.5) return 'R';
    if (n < 67.5) return 'J';
    if (n < 112.5) return 'B';
    if (n < 157.5) return 'H';
    if (n < 202.5) return 'L';
    if (n < 247.5) return 'G';
    if (n < 292.5) return 'F';
    return 'I';
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const dx = evt.nativeEvent.locationX - cx;
        const dy = evt.nativeEvent.locationY - cy;
        handleMove(dx, dy);
      },
      onPanResponderMove: (evt, gestureState) => {
        // gestureState.dx/dy are the accumulated distance from the original touch point.
        // evt.nativeEvent.locationX/Y are relative to the component bounds.
        const dx = evt.nativeEvent.locationX - cx;
        const dy = evt.nativeEvent.locationY - cy;
        handleMove(dx, dy);
      },
      onPanResponderRelease: () => {
        setThumbPos({ x: 0, y: 0 });
        if (lastCmdRef.current !== 'S') {
          lastCmdRef.current = 'S';
          onMove('S');
        }
      },
      onPanResponderTerminate: () => {
        setThumbPos({ x: 0, y: 0 });
        if (lastCmdRef.current !== 'S') {
          lastCmdRef.current = 'S';
          onMove('S');
        }
      },
    })
  ).current;

  const handleMove = (dx: number, dy: number) => {
    if (outerR === 0) return;
    const dist = Math.hypot(dx, dy);
    let newX, newY;
    
    if (dist <= outerR) {
      newX = dx;
      newY = dy;
    } else {
      const ang = Math.atan2(dy, dx);
      newX = outerR * Math.cos(ang);
      newY = outerR * Math.sin(ang);
    }
    
    setThumbPos({ x: newX, y: newY });

    const cmd = calcCmd(newX, newY, Math.min(dist, outerR));
    if (cmd !== lastCmdRef.current) {
      lastCmdRef.current = cmd;
      onMove(cmd);
    }
  };

  return (
    <View style={styles.container} onLayout={onLayout} {...panResponder.panHandlers}>
      {layout.width > 0 && (
        <View
          style={[
            styles.base,
            {
              width: outerR * 2,
              height: outerR * 2,
              borderRadius: outerR,
            },
          ]}
        >
          {/* Crosshair horizontal */}
          <View style={[styles.crosshair, { width: outerR * 1.76, height: 1 }]} />
          {/* Crosshair vertical */}
          <View style={[styles.crosshair, { height: outerR * 1.76, width: 1 }]} />
          
          <View
            style={[
              styles.depthRing1,
              {
                width: outerR * 0.68 * 2,
                height: outerR * 0.68 * 2,
                borderRadius: outerR * 0.68,
                borderWidth: outerR * 0.022,
              },
            ]}
          />
          <View
            style={[
              styles.depthRing2,
              {
                width: outerR * 0.42 * 2,
                height: outerR * 0.42 * 2,
                borderRadius: outerR * 0.42,
                borderWidth: outerR * 0.018,
              },
            ]}
          />

          <View
            style={[
              styles.thumb,
              {
                width: thumbR * 2,
                height: thumbR * 2,
                borderRadius: thumbR,
                transform: [{ translateX: thumbPos.x }, { translateY: thumbPos.y }],
              },
            ]}
          >
             <View style={[styles.highlight, { width: thumbR, height: thumbR, borderRadius: thumbR/2, top: thumbR/4, left: thumbR/4 }]} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: '100%',
  },
  base: {
    backgroundColor: C_BG_CENTER,
    borderColor: C_OUTER_RING,
    borderWidth: 4, // roughly outerR * 0.024
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 10,
  },
  depthRing1: {
    position: 'absolute',
    borderColor: C_DEPTH_RING1,
  },
  depthRing2: {
    position: 'absolute',
    borderColor: C_DEPTH_RING2,
  },
  crosshair: {
    position: 'absolute',
    backgroundColor: C_CROSS,
  },
  thumb: {
    position: 'absolute',
    backgroundColor: C_THUMB_MID,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 7 },
    shadowOpacity: 0.6,
    shadowRadius: 5,
    elevation: 8,
  },
  highlight: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.15)',
  }
});
