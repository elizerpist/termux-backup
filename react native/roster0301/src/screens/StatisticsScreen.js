import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart } from 'react-native-chart-kit';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { COLORS } from '../constants/colors';
import { WorkerDB } from '../database/WorkerDB';
import { ScheduleDB } from '../database/ScheduleDB';
import BackChevron from '../components/BackChevron';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const HUNGARIAN_MONTHS = [
  'január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
];

const timeToMin = (t) => {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const getDuration = (start, end) => {
  const s = timeToMin(start);
  const e = timeToMin(end);
  return e > s ? (e - s) / 60 : (1440 - s + e) / 60;
};

const StatisticsScreen = ({ navigation }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-indexed
  const [workers, setWorkers] = useState([]);
  const [hoursMap, setHoursMap] = useState({}); // workerId → minutes
  const [allEntries, setAllEntries] = useState([]);
  const [loading, setLoading] = useState(false);

  const monthName = `${year}. ${HUNGARIAN_MONTHS[month]}`;

  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  useEffect(() => {
    loadData();
  }, [year, month]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ws, entriesByDate] = await Promise.all([
        WorkerDB.getAllWorkers(),
        ScheduleDB.getEntriesByMonth(year, month),
      ]);
      setWorkers(ws);

      const flat = Object.values(entriesByDate).flat();
      setAllEntries(flat);

      // Build hours map from entries (overnight-aware)
      const hm = {};
      for (const e of flat) {
        if (e.worker_id) {
          const s = timeToMin(e.start_time);
          const en = timeToMin(e.end_time);
          const mins = en > s ? en - s : 1440 - s + en;
          hm[e.worker_id] = (hm[e.worker_id] || 0) + mins;
        }
      }
      setHoursMap(hm);
    } catch (err) {
      console.error('StatisticsScreen loadData error:', err);
    } finally {
      setLoading(false);
    }
  };

  const hasChart = workers.length > 0 && workers.some(w => hoursMap[w.id]);

  const chartData = {
    labels: workers.map(w => w.name.split(' ').pop()),
    datasets: [{ data: workers.map(w => Math.round((hoursMap[w.id] || 0) / 60 * 10) / 10) }],
  };

  const exportCSV = async () => {
    try {
      const header = 'Dátum,Szerepkör,Kezdés,Befejezés,Munkavállaló,Óra\n';
      const rows = allEntries.map(e => [
        e.date,
        `"${(e.role_name || '').replace(/"/g, '""')}"`,
        e.start_time || '',
        e.end_time || '',
        `"${(e.worker_name || '-').replace(/"/g, '""')}"`,
        getDuration(e.start_time, e.end_time).toFixed(1),
      ].join(',')).join('\n');
      const path = FileSystem.documentDirectory + `beosztás_${year}_${month + 1}.csv`;
      await FileSystem.writeAsStringAsync(path, header + rows, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      await Sharing.shareAsync(path);
    } catch (err) {
      console.error('CSV export error:', err);
    }
  };

  const exportPDF = async () => {
    try {
      const rowsHtml = allEntries.map(e => `<tr>
        <td>${e.date}</td>
        <td>${e.role_name || ''}</td>
        <td>${e.start_time || ''}</td>
        <td>${e.end_time || ''}</td>
        <td>${e.worker_name || '-'}</td>
        <td>${getDuration(e.start_time, e.end_time).toFixed(1)}h</td>
      </tr>`).join('');

      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
        <h2>Beosztás – ${monthName}</h2>
        <table border="1" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:12px">
          <tr style="background:#f0f0f0">
            <th>Dátum</th><th>Szerepkör</th><th>Kezdés</th>
            <th>Befejezés</th><th>Munkavállaló</th><th>Óra</th>
          </tr>
          ${rowsHtml}
        </table>
      </body></html>`;

      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
    } catch (err) {
      console.error('PDF export error:', err);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Statisztika</Text>
        <View style={styles.exportButtons}>
          <TouchableOpacity style={styles.exportBtn} onPress={exportCSV}>
            <Text style={styles.exportBtnText}>CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.exportBtn, styles.pdfBtn]} onPress={exportPDF}>
            <Text style={styles.exportBtnText}>PDF</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Month selector */}
        <View style={styles.monthRow}>
          <TouchableOpacity onPress={prevMonth} style={styles.chevronBtn}>
            <Text style={styles.chevron}>{'‹'}</Text>
          </TouchableOpacity>
          <Text style={styles.monthText}>{monthName}</Text>
          <TouchableOpacity onPress={nextMonth} style={styles.chevronBtn}>
            <Text style={styles.chevron}>{'›'}</Text>
          </TouchableOpacity>
        </View>

        {loading && <ActivityIndicator style={styles.loader} color={COLORS.primary} />}

        {/* Bar chart */}
        {!loading && hasChart && (
          <View style={styles.chartContainer}>
            <BarChart
              data={chartData}
              width={SCREEN_WIDTH - 32}
              height={200}
              yAxisSuffix="h"
              chartConfig={{
                backgroundColor: COLORS.surface,
                backgroundGradientFrom: COLORS.surface,
                backgroundGradientTo: COLORS.surface,
                decimalPlaces: 1,
                color: (opacity = 1) => `rgba(74, 144, 226, ${opacity})`,
                labelColor: () => COLORS.text,
                style: { borderRadius: 8 },
              }}
              style={{ borderRadius: 8 }}
              showValuesOnTopOfBars
              fromZero
            />
          </View>
        )}

        {!loading && allEntries.length === 0 && (
          <Text style={styles.emptyText}>Nincs adat ehhez a hónaphoz</Text>
        )}

        {/* Entries table */}
        {!loading && allEntries.length > 0 && (
          <View style={styles.tableContainer}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableCell, styles.headerCell, { flex: 2 }]}>Dátum</Text>
              <Text style={[styles.tableCell, styles.headerCell, { flex: 3 }]}>Szerepkör</Text>
              <Text style={[styles.tableCell, styles.headerCell, { flex: 3 }]}>Munkaváll.</Text>
              <Text style={[styles.tableCell, styles.headerCell, { flex: 1 }]}>Óra</Text>
            </View>
            {allEntries.map((e, i) => (
              <View key={e.id} style={[styles.tableRow, i % 2 === 1 && styles.tableRowAlt]}>
                <Text style={[styles.tableCell, { flex: 2 }]}>{e.date?.slice(5)}</Text>
                <Text style={[styles.tableCell, { flex: 3 }]} numberOfLines={1}>{e.role_name || '-'}</Text>
                <Text style={[styles.tableCell, { flex: 3 }]} numberOfLines={1}>{e.worker_name || '-'}</Text>
                <Text style={[styles.tableCell, { flex: 1 }]}>
                  {getDuration(e.start_time, e.end_time).toFixed(1)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  exportButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    backgroundColor: COLORS.worldBlue,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  pdfBtn: {
    backgroundColor: COLORS.primary,
  },
  exportBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 16,
  },
  chevronBtn: {
    padding: 8,
  },
  chevron: {
    fontSize: 30,
    color: COLORS.text,
    lineHeight: 32,
  },
  monthText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    minWidth: 180,
    textAlign: 'center',
  },
  loader: {
    marginTop: 32,
  },
  chartContainer: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textSecondary,
    marginTop: 32,
    fontSize: 16,
  },
  tableContainer: {
    margin: 16,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 32,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    backgroundColor: COLORS.background,
  },
  tableRowAlt: {
    backgroundColor: '#F5F5F5',
  },
  tableCell: {
    fontSize: 12,
    color: COLORS.text,
    paddingHorizontal: 6,
  },
  headerCell: {
    fontWeight: '700',
  },
});

export default StatisticsScreen;
