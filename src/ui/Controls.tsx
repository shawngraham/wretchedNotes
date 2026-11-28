import React, {useContext, useEffect, useRef} from 'react';
import {LayerContext} from './layer.ts';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {GestureResponderEvent, StyleProp, ViewStyle} from 'react-native';
import {C, F, MIN_TAP} from './theme.ts';
import {inputRouter} from './inputRouter.ts';

let counter = 0;

export function Btn(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  style?: StyleProp<ViewStyle>;
  sub?: string;
}): React.JSX.Element {
  const {label, onPress, disabled = false, primary = false, style, sub} = props;
  const layer = useContext(LayerContext);
  const idRef = useRef('');
  if (!idRef.current) idRef.current = `btn-${++counter}`;
  const id = idRef.current;
  const viewRef = useRef<View>(null);
  const latest = useRef({onPress, disabled});
  latest.current = {onPress, disabled};

  useEffect(() => {
    return inputRouter.register(id, {
      layer,
      measure: () =>
        new Promise(resolve => {
          if (!viewRef.current) return resolve(null);
          viewRef.current.measureInWindow((x, y, width, height) => resolve({x, y, width, height}));
        }),
      disabled: () => latest.current.disabled,
      press: () => latest.current.onPress(),
    });
  }, [id, layer]);

  return (
    <Pressable
      ref={viewRef}
      onLayout={() => void inputRouter.remeasure(id)}
      onPress={(e: GestureResponderEvent) => inputRouter.touch(id, e?.nativeEvent?.timestamp || 0)}
      accessibilityRole="button"
      accessibilityState={{disabled}}
      style={[styles.btn, primary && styles.primary, disabled && styles.disabled, style]}>
      <Text style={[styles.label, primary && styles.primaryLabel, disabled && styles.disabledLabel]}>{label}</Text>
      {sub ? <Text style={[styles.sub, primary && styles.primaryLabel]}>{sub}</Text> : null}
    </Pressable>
  );
}

export function Rule(): React.JSX.Element {
  return <View style={styles.rule} />;
}

export function H(props: {children: React.ReactNode}): React.JSX.Element {
  return <Text style={styles.h}>{props.children}</Text>;
}

export function P(props: {children: React.ReactNode; dim?: boolean}): React.JSX.Element {
  return <Text style={[styles.p, props.dim && {color: C.dim}]}>{props.children}</Text>;
}

const styles = StyleSheet.create({
  btn: {
    minHeight: MIN_TAP,
    borderWidth: 3,
    borderColor: C.rule,
    backgroundColor: C.bg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 6,
  },
  primary: {backgroundColor: C.fg},
  disabled: {borderColor: C.faint},
  label: {fontSize: F.body, fontWeight: '700', color: C.fg, textAlign: 'center'},
  primaryLabel: {color: C.bg},
  disabledLabel: {color: C.faint},
  sub: {fontSize: F.small, color: C.dim, textAlign: 'center'},
  rule: {height: 3, backgroundColor: C.rule, marginVertical: 12},
  h: {fontSize: F.big, fontWeight: '800', color: C.fg, marginBottom: 6},
  p: {fontSize: F.body, color: C.fg, lineHeight: 30, marginBottom: 8},
});
