import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

type CompletedGame = {
  date: string;
  games: string[];
};

type HuntingHeatmapProps = {
  initialYear?: number;
};

const COLORS = {
  background: '#0D1410',
  card: '#16221B',
  border: '#23352A',
  muted: '#8A9B8F',
  text: '#E6F0E8',
  green: '#2EA043',
  greenBright: '#3FB950',
  empty: '#1B2A20',
};

const MOCK_COMPLETIONS: CompletedGame[] = [
  { date: '2026-01-08', games: ['Hades'] },
  { date: '2026-01-19', games: ['Portal 2'] },
  { date: '2026-02-04', games: ['Celeste'] },
  { date: '2026-03-12', games: ['Hollow Knight'] },
  { date: '2026-03-27', games: ['Inside'] },
  { date: '2026-04-09', games: ['Ori and the Blind Forest'] },
  { date: '2026-05-16', games: ['Undertale'] },
  { date: '2026-06-02', games: ['Dead Cells'] },
  { date: '2026-06-14', games: ['Stardew Valley'] },
  { date: '2026-06-28', games: ['The Witness'] },
  { date: '2026-08-05', games: ['Dishonored'] },
  { date: '2026-09-21', games: ['Titanfall 2'] },
  { date: '2026-11-11', games: ['A Short Hike'] },
];

const MONTHS = [
  'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc',
];

const WEEKDAYS = ['Lun', 'Mer', 'Ven'];
const CELL_SIZE = 12;
const CELL_GAP = 4;
const STEP = CELL_SIZE + CELL_GAP;
const TOP_OFFSET = 24;
const LEFT_OFFSET = 30;
const GRID_HEIGHT = STEP * 7 - CELL_GAP;

function toDateKey(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function getMonday(date: Date): Date {
  const result = new Date(date);
  const day = (result.getUTCDay() + 6) % 7;
  result.setUTCDate(result.getUTCDate() - day);
  return result;
}

function formatLongDate(key: string): string {
  return dateFromKey(key).toLocaleDateString('fr-CA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export default function HuntingHeatmap({
  initialYear = new Date().getFullYear(),
}: HuntingHeatmapProps) {
  const [year, setYear] = useState(initialYear);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const completionsByDate = useMemo(() => {
    const result = new Map<string, string[]>();
    MOCK_COMPLETIONS.forEach((completion) => {
      if (completion.date.startsWith(String(year))) {
        result.set(completion.date, completion.games);
      }
    });
    return result;
  }, [year]);

  const calendar = useMemo(() => {
    const firstDay = new Date(Date.UTC(year, 0, 1));
    const lastDay = new Date(Date.UTC(year, 11, 31));
    const start = getMonday(firstDay);
    const end = getMonday(lastDay);
    end.setUTCDate(end.getUTCDate() + 6);

    const days: Date[] = [];
    for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      days.push(new Date(cursor));
    }

    const weeks = Math.ceil(days.length / 7);
    const monthPositions = MONTHS.map((month, index) => {
      const monthStart = new Date(Date.UTC(year, index, 1));
      const dayOffset = Math.floor((monthStart.getTime() - start.getTime()) / 86400000);
      return { month, x: LEFT_OFFSET + Math.floor(dayOffset / 7) * STEP };
    });

    return { days, weeks, monthPositions };
  }, [year]);

  const totalGames = Array.from(completionsByDate.values()).reduce(
    (total, games) => total + games.length,
    0,
  );

  const bestMonth = useMemo(() => {
    const counts = new Array(12).fill(0) as number[];
    completionsByDate.forEach((games, date) => {
      counts[dateFromKey(date).getUTCMonth()] += games.length;
    });
    const bestCount = Math.max(0, ...counts);
    if (bestCount === 0) return null;
    return { name: MONTHS[counts.indexOf(bestCount)], count: bestCount };
  }, [completionsByDate]);

  const selectedGames = selectedDate ? completionsByDate.get(selectedDate) ?? [] : [];
  const svgWidth = LEFT_OFFSET + calendar.weeks * STEP + 4;
  const svgHeight = TOP_OFFSET + GRID_HEIGHT + 8;

  function getCellColor(dateKey: string): string {
    const count = completionsByDate.get(dateKey)?.length ?? 0;
    if (count === 0) return COLORS.empty;
    if (count === 1) return COLORS.green;
    return COLORS.greenBright;
  }

  return (
    <View style={styles.container}>
      <View style={styles.yearHeader}>
        <View>
          <Text style={styles.eyebrow}>VOTRE PROGRESSION</Text>
          <Text style={styles.title}>Hunting activity</Text>
        </View>
        <View style={styles.yearControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Année précédente"
            onPress={() => {
              setYear((current) => current - 1);
              setSelectedDate(null);
            }}
            style={styles.yearButton}>
            <Text style={styles.yearButtonText}>‹</Text>
          </Pressable>
          <Text style={styles.yearText}>{year}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Année suivante"
            onPress={() => {
              setYear((current) => current + 1);
              setSelectedDate(null);
            }}
            style={styles.yearButton}>
            <Text style={styles.yearButtonText}>›</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{totalGames}</Text>
          <Text style={styles.statLabel}>Jeux complétés</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{completionsByDate.size}</Text>
          <Text style={styles.statLabel}>Jours actifs</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{bestMonth?.name ?? '—'}</Text>
          <Text style={styles.statLabel}>Mois record</Text>
        </View>
      </View>

      <View style={styles.heatmapCard}>
        <Text style={styles.cardTitle}>Activité sur l'année</Text>
        <Text style={styles.cardSubtitle}>
          Chaque carré représente un jeu terminé à 100 %.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <Svg width={svgWidth} height={svgHeight}>
              {calendar.monthPositions.map(({ month, x }) => (
                <SvgText
                  key={month}
                  x={x}
                  y={13}
                  fill={COLORS.muted}
                  fontSize={10}>
                  {month}
                </SvgText>
              ))}
              {WEEKDAYS.map((day, index) => {
                const row = index * 2;
                return (
                  <SvgText
                    key={day}
                    x={0}
                    y={TOP_OFFSET + row * STEP + 10}
                    fill={COLORS.muted}
                    fontSize={9}>
                    {day}
                  </SvgText>
                );
              })}
              {calendar.days.map((date) => {
                const dateKey = toDateKey(date);
                const isCurrentYear = date.getUTCFullYear() === year;
                const dayOffset = Math.floor(
                  (date.getTime() - calendar.days[0].getTime()) / 86400000,
                );
                const column = Math.floor(dayOffset / 7);
                const row = dayOffset % 7;
                const x = LEFT_OFFSET + column * STEP;
                const y = TOP_OFFSET + row * STEP;

                return (
                  <Rect
                    key={dateKey}
                    x={x}
                    y={y}
                    width={CELL_SIZE}
                    height={CELL_SIZE}
                    rx={3}
                    fill={isCurrentYear ? getCellColor(dateKey) : 'transparent'}
                    stroke={selectedDate === dateKey ? COLORS.text : 'transparent'}
                    strokeWidth={selectedDate === dateKey ? 1.5 : 0}
                    onPress={() => {
                      if (isCurrentYear) setSelectedDate(dateKey);
                    }}
                  />
                );
              })}
            </Svg>
          </View>
        </ScrollView>

        <View style={styles.legend}>
          <Text style={styles.legendText}>Moins</Text>
          <View style={[styles.legendCell, { backgroundColor: COLORS.empty }]} />
          <View style={[styles.legendCell, { backgroundColor: COLORS.green }]} />
          <View style={[styles.legendCell, { backgroundColor: COLORS.greenBright }]} />
          <Text style={styles.legendText}>Plus</Text>
        </View>
      </View>

      <View style={styles.detailsCard}>
        <Text style={styles.cardTitle}>
          {selectedDate ? formatLongDate(selectedDate) : 'Détails du jour'}
        </Text>
        {!selectedDate ? (
          <Text style={styles.emptyText}>
            Sélectionnez une journée dans le calendrier pour voir les jeux terminés.
          </Text>
        ) : selectedGames.length > 0 ? (
          selectedGames.map((game) => (
            <View key={game} style={styles.gameRow}>
              <View style={styles.gameDot} />
              <Text style={styles.gameName}>{game}</Text>
              <Text style={styles.completedLabel}>100 %</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>
            Aucun jeu terminé cette journée.
          </Text>
        )}
      </View>

      <Text style={styles.disclaimer}>
        Données de démonstration — la synchronisation Steam sera ajoutée ensuite.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 18,
  },
  yearHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: COLORS.greenBright,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
  },
  yearControls: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  yearButton: {
    alignItems: 'center',
    height: 30,
    justifyContent: 'center',
    width: 28,
  },
  yearButtonText: {
    color: COLORS.text,
    fontSize: 25,
    lineHeight: 28,
  },
  yearText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    minWidth: 38,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    minHeight: 76,
    justifyContent: 'center',
    padding: 12,
  },
  statValue: {
    color: COLORS.greenBright,
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
  },
  heatmapCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    overflow: 'hidden',
    padding: 16,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  cardSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginBottom: 5,
  },
  legend: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  legendCell: {
    borderRadius: 3,
    height: 10,
    width: 10,
  },
  legendText: {
    color: COLORS.muted,
    fontSize: 10,
    marginHorizontal: 3,
  },
  detailsCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
  },
  gameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  gameDot: {
    backgroundColor: COLORS.greenBright,
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  gameName: {
    color: COLORS.text,
    flex: 1,
    fontSize: 13,
  },
  completedLabel: {
    color: COLORS.greenBright,
    fontSize: 11,
    fontWeight: '700',
  },
  disclaimer: {
    color: COLORS.muted,
    fontSize: 10,
    textAlign: 'center',
  },
});
