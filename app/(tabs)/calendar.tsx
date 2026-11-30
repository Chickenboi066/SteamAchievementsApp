import { ScrollView, StyleSheet, Text, View } from 'react-native';

import HuntingHeatmap from '@/components/calendar/HuntingHeatmap';

const COLORS = {
  background: '#0D1410',
  text: '#E6F0E8',
  muted: '#8A9B8F',
};

export default function CalendarScreen() {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.kicker}>STEAM ACHIEVEMENTS</Text>
        <Text style={styles.heading}>Calendar</Text>
        <Text style={styles.description}>
          Suivez votre progression et vos jeux terminés à 100 %.
        </Text>
      </View>

      <HuntingHeatmap />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 24,
    maxWidth: 1000,
    paddingHorizontal: 20,
    paddingBottom: 40,
    paddingTop: 28,
    width: '100%',
  },
  header: {
    gap: 6,
  },
  kicker: {
    color: '#3FB950',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  heading: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '800',
  },
  description: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
  },
});
