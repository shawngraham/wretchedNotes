import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {LayerContext} from './layer.ts';
import {C, F} from './theme.ts';

/**
 * A compact modal laid over the screen inside the same view tree (no native dialog, so pen routing and
 * measurement work as everywhere else). Buttons inside get `layer`; the pen router then ignores
 * everything underneath.
 */
export function Sheet(props: {
  layer: number;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}): React.JSX.Element {
  return (
    <LayerContext.Provider value={props.layer}>
      <View style={styles.backdrop} onStartShouldSetResponder={() => true}>
        <View style={styles.panel}>
          {props.title ? (
            <View style={styles.head}>
              <Text style={styles.title} numberOfLines={2}>{props.title}</Text>
            </View>
          ) : null}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
            {props.children}
          </ScrollView>
          {props.footer ? <View style={styles.footer}>{props.footer}</View> : null}
        </View>
      </View>
    </LayerContext.Provider>
  );
}

const styles = StyleSheet.create({
  // Transparent backdrop: the game stays visible around the panel. It still absorbs touches.
  backdrop: {...StyleSheet.absoluteFillObject, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 40},
  // The panel is as tall as its content, up to 78% of the screen; longer content scrolls inside it.
  panel: {backgroundColor: C.bg, borderWidth: 4, borderColor: C.rule, maxHeight: '78%'},
  head: {borderBottomWidth: 3, borderColor: C.rule, padding: 12, flexShrink: 0},
  title: {fontSize: F.big, fontWeight: '800', color: C.fg},
  scroll: {flexGrow: 0, flexShrink: 1},
  body: {padding: 14, paddingBottom: 14},
  footer: {borderTopWidth: 3, borderColor: C.rule, padding: 8, flexShrink: 0},
});
