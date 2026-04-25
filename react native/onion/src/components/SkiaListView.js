import React, { useRef, useState } from 'react';
import { View, StyleSheet, Dimensions, ScrollView, Text, TouchableOpacity } from 'react-native';
import { Canvas, Group, RoundedRect, Text as SkiaText, matchFont } from '@shopify/react-native-skia';
import { GestureDetector, Gesture, NativeViewGestureHandler } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { getColorForSlot } from '../utils/slotManager';
import { isHungarianHoliday } from '../utils/hungarianHolidays';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const LIST_PADDING = 8;
const CANVAS_WIDTH = SCREEN_WIDTH - LIST_PADDING * 2;
const DAY_COL_WIDTH = 36;
const COL_GAP = 3;
const ROLES_COL_WIDTH = 90;
// Worker area fills the space between day col and roles col
const WORKER_AREA_WIDTH = CANVAS_WIDTH - DAY_COL_WIDTH - COL_GAP - ROLES_COL_WIDTH - COL_GAP;
// 4 visible worker columns at a time
const VISIBLE_WORKER_COLS = 4;
const WORKER_COL_WIDTH = Math.floor(
  (WORKER_AREA_WIDTH - (VISIBLE_WORKER_COLS - 1) * COL_GAP) / VISIBLE_WORKER_COLS
);
// Total worker column slots (scroll to see more)
const TOTAL_WORKER_COLS = 8;
const WORKER_STRIP_WIDTH = TOTAL_WORKER_COLS * (WORKER_COL_WIDTH + COL_GAP);
const MAX_H_OFFSET = Math.max(0, WORKER_STRIP_WIDTH - WORKER_AREA_WIDTH);

const HEADER_HEIGHT = 52;
const ROW_HEIGHT = 38;
const ROW_GAP = 2;

const SkiaListView = ({
  month,
  year,
  scheduleEntries = {},
  listWorkerColumns,  // array of TOTAL_WORKER_COLS: { id, name, color_slot } or null
  highlightedListCell,
  onHighlightListCell,
  selectedItem,
  onNextMonth,
  onPrevMonth,
}) => {
  const monthNames = [
    'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
    'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
  ];

  // Horizontal scroll state (pixels scrolled in worker area)
  const [hOffset, setHOffset] = useState(0);
  const hOffsetShared = useSharedValue(0);
  const hStartShared = useSharedValue(0);
  const nativeScrollRef = useRef(null);

  // Horizontal pan gesture — shared between header and data worker canvases
  const hPanHeader = Gesture.Pan()
    .simultaneousWithExternalGesture(nativeScrollRef)
    .activeOffsetX([-8, 8])
    .failOffsetY([-20, 20])
    .onBegin(() => {
      'worklet';
      hStartShared.value = hOffsetShared.value;
    })
    .onUpdate((e) => {
      'worklet';
      const next = Math.max(0, Math.min(MAX_H_OFFSET, hStartShared.value - e.translationX));
      hOffsetShared.value = next;
      runOnJS(setHOffset)(next);
    });

  const hPanData = Gesture.Pan()
    .simultaneousWithExternalGesture(nativeScrollRef)
    .activeOffsetX([-8, 8])
    .failOffsetY([-20, 20])
    .onBegin(() => {
      'worklet';
      hStartShared.value = hOffsetShared.value;
    })
    .onUpdate((e) => {
      'worklet';
      const next = Math.max(0, Math.min(MAX_H_OFFSET, hStartShared.value - e.translationX));
      hOffsetShared.value = next;
      runOnJS(setHOffset)(next);
    });

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dataHeight = daysInMonth * (ROW_HEIGHT + ROW_GAP);

  // Fonts
  const dayFont = matchFont({ fontFamily: 'System', fontSize: 12, fontWeight: '600' });
  const workerFont = matchFont({ fontFamily: 'System', fontSize: 9, fontWeight: '600' });
  const pillFont = matchFont({ fontFamily: 'System', fontSize: 8, fontWeight: '500' });
  const rolesHdrFont = matchFont({ fontFamily: 'System', fontSize: 10, fontWeight: '600' });

  // Column X position in the worker canvas (after horizontal scroll)
  const colCanvasX = (colIdx) => colIdx * (WORKER_COL_WIDTH + COL_GAP) - hOffset;

  // Whether a column is visible in the worker canvas
  const isColVisible = (colIdx) => {
    const x = colCanvasX(colIdx);
    return x + WORKER_COL_WIDTH > 0 && x < WORKER_AREA_WIDTH;
  };

  const getRowY = (dayIdx) => dayIdx * (ROW_HEIGHT + ROW_GAP);

  const formatDate = (dayNum) => {
    const monthStr = String(month + 1).padStart(2, '0');
    const dayStr = String(dayNum).padStart(2, '0');
    return `${year}-${monthStr}-${dayStr}`;
  };

  const truncateText = (text, maxWidth, font) => {
    if (!text) return '';
    if (font.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 0) {
      t = t.slice(0, -1);
      if (font.measureText(t + '..').width <= maxWidth) return t + '..';
    }
    return '';
  };

  // Tap handlers (JS thread)
  const handleDayTap = () => {
    onHighlightListCell(null);
  };

  const handleWorkerHeaderTap = (tapX) => {
    const stripX = tapX + hOffset;
    const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
    if (colIdx < 0 || colIdx >= TOTAL_WORKER_COLS) return;
    const localX = stripX - colIdx * (WORKER_COL_WIDTH + COL_GAP);
    if (localX > WORKER_COL_WIDTH) return; // tap in gap

    if (highlightedListCell?.type === 'header' && highlightedListCell.colIndex === colIdx) {
      onHighlightListCell(null);
    } else {
      onHighlightListCell({ type: 'header', colIndex: colIdx });
    }
  };

  const handleWorkerDataTap = (tapX, tapY) => {
    const stripX = tapX + hOffset;
    const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
    if (colIdx < 0 || colIdx >= TOTAL_WORKER_COLS) return;
    const localX = stripX - colIdx * (WORKER_COL_WIDTH + COL_GAP);
    if (localX > WORKER_COL_WIDTH) return; // gap

    const worker = listWorkerColumns?.[colIdx];
    if (!worker) return;

    const dayIdx = Math.floor(tapY / (ROW_HEIGHT + ROW_GAP));
    if (dayIdx < 0 || dayIdx >= daysInMonth) return;

    const dayNum = dayIdx + 1;
    const dateStr = formatDate(dayNum);

    if (
      highlightedListCell?.type === 'cell' &&
      highlightedListCell.colIndex === colIdx &&
      highlightedListCell.dayNum === dayNum
    ) {
      onHighlightListCell(null);
    } else {
      onHighlightListCell({ type: 'cell', colIndex: colIdx, dayNum, dateStr, workerId: worker.id });
    }
  };

  // Tap gestures (worklet → JS)
  const dayTapGesture = Gesture.Tap().onEnd(() => {
    'worklet';
    runOnJS(handleDayTap)();
  });

  const workerHeaderTap = Gesture.Tap().onEnd((e) => {
    'worklet';
    runOnJS(handleWorkerHeaderTap)(e.x);
  });

  const workerDataTap = Gesture.Tap().onEnd((e) => {
    'worklet';
    runOnJS(handleWorkerDataTap)(e.x, e.y);
  });

  // Combined gestures: Race — pan wins on horizontal swipe, tap wins on quick press
  const workerHeaderGesture = Gesture.Race(hPanHeader, workerHeaderTap);
  const workerDataGesture = Gesture.Race(hPanData, workerDataTap);

  // Canvas keys — hOffset NOT included (re-render updates content without full rebuild)
  const workerColKey = (listWorkerColumns || []).slice(0, TOTAL_WORKER_COLS).map(w => w?.id || '').join(',');
  const hlKey = highlightedListCell
    ? `${highlightedListCell.type}-${highlightedListCell.colIndex}-${highlightedListCell.dayNum || ''}`
    : 'none';
  const totalEntries = Object.values(scheduleEntries).reduce((s, a) => s + a.length, 0);

  const dayHeaderKey = `lhdr-day-${month}-${year}`;
  const workerHeaderKey = `lhdr-wk-${month}-${year}-${workerColKey}-${hlKey}`;
  const rolesHeaderKey = `lhdr-roles-${month}-${year}`;
  const dayDataKey = `ldata-day-${month}-${year}`;
  const workerDataKey = `ldata-wk-${month}-${year}-${totalEntries}-${workerColKey}-${hlKey}`;
  const rolesDataKey = `ldata-roles-${month}-${year}-${totalEntries}`;

  // Precompute "Nap" header text position
  const napText = 'Nap';
  const napTextW = dayFont.measureText(napText).width;
  const napTextX = DAY_COL_WIDTH / 2 - napTextW / 2;
  const napTextY = HEADER_HEIGHT / 2 + 5;

  // Precompute "Szerepek" header text position
  const rolesHdrText = 'Szerepek';
  const rolesHdrTextW = rolesHdrFont.measureText(rolesHdrText).width;
  const rolesHdrTextX = ROLES_COL_WIDTH / 2 - rolesHdrTextW / 2;
  const rolesHdrTextY = HEADER_HEIGHT / 2 + 5;

  return (
    <View style={styles.container}>
      {/* ── MONTH HEADER with chevrons ── */}
      <View style={styles.monthHeader}>
        <TouchableOpacity onPress={onPrevMonth} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.monthText}>{monthNames[month]} {year}</Text>
        <TouchableOpacity onPress={onNextMonth} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-forward" size={22} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {/* ── COLUMN HEADERS (fixed, not scrollable vertically) ── */}
      <View style={styles.headerRow}>
        {/* Day column header */}
        <GestureDetector gesture={dayTapGesture}>
          <Canvas key={dayHeaderKey} style={{ width: DAY_COL_WIDTH, height: HEADER_HEIGHT }}>
            <RoundedRect x={0} y={6} width={DAY_COL_WIDTH} height={HEADER_HEIGHT - 12} r={6} color="#E8E8E8" />
            <SkiaText x={napTextX} y={napTextY} text={napText} font={dayFont} color={COLORS.textSecondary} />
          </Canvas>
        </GestureDetector>

        <View style={{ width: COL_GAP }} />

        {/* Worker area header (horizontally scrollable) */}
        <GestureDetector gesture={workerHeaderGesture}>
          <Canvas key={workerHeaderKey} style={{ width: WORKER_AREA_WIDTH, height: HEADER_HEIGHT }}>
            {Array.from({ length: TOTAL_WORKER_COLS }, (_, colIdx) => {
              if (!isColVisible(colIdx)) return null;
              const colX = colCanvasX(colIdx);
              const worker = listWorkerColumns?.[colIdx];
              const isHl = highlightedListCell?.type === 'header' && highlightedListCell.colIndex === colIdx;

              if (!worker) {
                const plusText = '+';
                const plusW = dayFont.measureText(plusText).width;
                return (
                  <Group key={`hcol-${colIdx}`}>
                    <RoundedRect
                      x={colX} y={6} width={WORKER_COL_WIDTH} height={HEADER_HEIGHT - 12} r={6}
                      color={isHl ? '#C8E6C9' : '#F0F0F0'}
                    />
                    <SkiaText
                      x={colX + WORKER_COL_WIDTH / 2 - plusW / 2}
                      y={HEADER_HEIGHT / 2 + 5}
                      text={plusText}
                      font={dayFont}
                      color={isHl ? COLORS.success : COLORS.textSecondary}
                    />
                  </Group>
                );
              }

              const workerColor = getColorForSlot(worker.color_slot);
              const displayName = truncateText(worker.name, WORKER_COL_WIDTH - 8, workerFont);
              const nameW = workerFont.measureText(displayName).width;

              return (
                <Group key={`hcol-${colIdx}`}>
                  {isHl && (
                    <RoundedRect
                      x={colX - 2} y={4} width={WORKER_COL_WIDTH + 4} height={HEADER_HEIGHT - 8} r={8}
                      color={workerColor} opacity={0.35}
                    />
                  )}
                  <RoundedRect
                    x={colX} y={6} width={WORKER_COL_WIDTH} height={HEADER_HEIGHT - 12} r={6}
                    color={workerColor}
                  />
                  <SkiaText
                    x={colX + WORKER_COL_WIDTH / 2 - nameW / 2}
                    y={HEADER_HEIGHT / 2 + 5}
                    text={displayName}
                    font={workerFont}
                    color="#FFFFFF"
                  />
                </Group>
              );
            })}
          </Canvas>
        </GestureDetector>

        <View style={{ width: COL_GAP }} />

        {/* Roles column header (sticky right, read-only) */}
        <Canvas key={rolesHeaderKey} style={{ width: ROLES_COL_WIDTH, height: HEADER_HEIGHT }}>
          <RoundedRect x={0} y={6} width={ROLES_COL_WIDTH} height={HEADER_HEIGHT - 12} r={6} color="#E3EAF2" />
          <SkiaText
            x={rolesHdrTextX} y={rolesHdrTextY}
            text={rolesHdrText} font={rolesHdrFont} color="#4A6FA5"
          />
        </Canvas>
      </View>

      {/* ── DATA ROWS (vertically scrollable) ── */}
      <NativeViewGestureHandler ref={nativeScrollRef}>
        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
        >
          <View style={styles.dataRow}>
            {/* Day numbers column (sticky left) */}
            <GestureDetector gesture={dayTapGesture}>
              <Canvas key={dayDataKey} style={{ width: DAY_COL_WIDTH, height: dataHeight }}>
                {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                  const dayNum = dayIdx + 1;
                  const rowY = getRowY(dayIdx);
                  const date = new Date(year, month, dayNum);
                  const isRedDay = date.getDay() === 0 || isHungarianHoliday(date);
                  const dayStr = String(dayNum);
                  const dayStrW = dayFont.measureText(dayStr).width;
                  const dayTextX = DAY_COL_WIDTH / 2 - dayStrW / 2;
                  const dayTextY = rowY + ROW_HEIGHT / 2 + 5;

                  return (
                    <Group key={`day-${dayNum}`}>
                      <RoundedRect
                        x={0} y={rowY + 1} width={DAY_COL_WIDTH} height={ROW_HEIGHT - 2} r={4}
                        color={isRedDay ? '#FFE8E8' : '#F5F5F5'}
                      />
                      <SkiaText x={dayTextX} y={dayTextY} text={dayStr} font={dayFont}
                        color={isRedDay ? COLORS.error : COLORS.text} />
                    </Group>
                  );
                })}
              </Canvas>
            </GestureDetector>

            <View style={{ width: COL_GAP }} />

            {/* Worker columns area (horizontally scrollable by pan) */}
            <GestureDetector gesture={workerDataGesture}>
              <Canvas key={workerDataKey} style={{ width: WORKER_AREA_WIDTH, height: dataHeight }}>
                {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                  const dayNum = dayIdx + 1;
                  const rowY = getRowY(dayIdx);
                  const dateStr = formatDate(dayNum);
                  const allEntries = scheduleEntries[dateStr] || [];

                  // Precompute per-column data (only visible columns)
                  const colData = Array.from({ length: TOTAL_WORKER_COLS }, (_, colIdx) => {
                    if (!isColVisible(colIdx)) return null;
                    const colX = colCanvasX(colIdx);
                    const worker = listWorkerColumns?.[colIdx];
                    const isHl =
                      highlightedListCell?.type === 'cell' &&
                      highlightedListCell.colIndex === colIdx &&
                      highlightedListCell.dayNum === dayNum;

                    if (!worker) {
                      return { colIdx, colX, worker: null, isHl };
                    }

                    const cellEntries = allEntries.filter(e => e.worker_id === worker.id);
                    const pillWidth = WORKER_COL_WIDTH - 6;
                    const pillX = colX + 3;

                    const pills = cellEntries.slice(0, 2).map((entry, i) => {
                      const pillH = 12;
                      const pillY = rowY + 5 + i * (pillH + 2);
                      const skillColor = getColorForSlot(entry.color_slot);
                      const maxTextW = pillWidth - 6;
                      const text = truncateText(entry.role_name || '', maxTextW, pillFont);
                      const textW = pillFont.measureText(text).width;
                      const textX = pillX + pillWidth / 2 - textW / 2;
                      return { pillY, pillH, skillColor, text, textX, pillX, pillWidth };
                    });

                    const overflow = Math.max(0, cellEntries.length - 2);
                    const overflowText = overflow > 0 ? `+${overflow}` : '';
                    const overflowTextW = overflow > 0 ? pillFont.measureText(overflowText).width : 0;

                    return { colIdx, colX, worker, isHl, pills, overflow, overflowText, overflowTextW };
                  }).filter(Boolean);

                  return (
                    <Group key={`wrow-${dayNum}`}>
                      {colData.map(({ colIdx, colX, worker, isHl, pills, overflow, overflowText, overflowTextW }) => {
                        if (!worker) {
                          return (
                            <Group key={`wcell-${colIdx}`}>
                              <RoundedRect
                                x={colX} y={rowY + 1} width={WORKER_COL_WIDTH} height={ROW_HEIGHT - 2} r={4}
                                color="#EBEBEB"
                              />
                            </Group>
                          );
                        }

                        const borderColor = isHl ? '#2196F3' : '#DDDDDD';
                        const fillColor = isHl ? '#E3F2FD' : '#FFFFFF';

                        return (
                          <Group key={`wcell-${colIdx}`}>
                            <RoundedRect
                              x={colX} y={rowY + 1} width={WORKER_COL_WIDTH} height={ROW_HEIGHT - 2} r={4}
                              color={borderColor}
                            />
                            <RoundedRect
                              x={colX + 1} y={rowY + 2} width={WORKER_COL_WIDTH - 2} height={ROW_HEIGHT - 4} r={3}
                              color={fillColor}
                            />
                            {pills.map((p, i) => (
                              <Group key={`wpill-${i}`}>
                                <RoundedRect
                                  x={p.pillX} y={p.pillY} width={p.pillWidth} height={p.pillH} r={6}
                                  color={p.skillColor}
                                />
                                <SkiaText x={p.textX} y={p.pillY + 9} text={p.text} font={pillFont} color="#FFFFFF" />
                              </Group>
                            ))}
                            {overflow > 0 && (
                              <SkiaText
                                x={colX + WORKER_COL_WIDTH - overflowTextW - 3}
                                y={rowY + ROW_HEIGHT - 5}
                                text={overflowText}
                                font={pillFont}
                                color={COLORS.textSecondary}
                              />
                            )}
                          </Group>
                        );
                      })}
                    </Group>
                  );
                })}
              </Canvas>
            </GestureDetector>

            <View style={{ width: COL_GAP }} />

            {/* Roles column (sticky right, shows scheduled roles for each day) */}
            <Canvas key={rolesDataKey} style={{ width: ROLES_COL_WIDTH, height: dataHeight }}>
              {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                const dayNum = dayIdx + 1;
                const rowY = getRowY(dayIdx);
                const dateStr = formatDate(dayNum);
                const dayEntries = scheduleEntries[dateStr] || [];
                const pillWidth = ROLES_COL_WIDTH - 6;
                const pillX = 3;

                const visiblePills = dayEntries.slice(0, 2).map((entry, i) => {
                  const pillH = 12;
                  const pillY = rowY + 5 + i * (pillH + 2);
                  const roleColor = getColorForSlot(entry.color_slot);
                  const maxTextW = pillWidth - 6;
                  const text = truncateText(entry.role_name || '', maxTextW, pillFont);
                  const textW = pillFont.measureText(text).width;
                  const textX = pillX + pillWidth / 2 - textW / 2;
                  return { pillY, pillH, roleColor, text, textX };
                });

                const overflow = Math.max(0, dayEntries.length - 2);
                const overflowText = overflow > 0 ? `+${overflow}` : '';
                const overflowTextW = overflow > 0 ? pillFont.measureText(overflowText).width : 0;

                return (
                  <Group key={`roles-${dayNum}`}>
                    <RoundedRect
                      x={0} y={rowY + 1} width={ROLES_COL_WIDTH} height={ROW_HEIGHT - 2} r={4}
                      color="#EEF3FA"
                    />
                    {visiblePills.map((p, i) => (
                      <Group key={`rpill-${i}`}>
                        <RoundedRect
                          x={pillX} y={p.pillY} width={pillWidth} height={p.pillH} r={6}
                          color={p.roleColor}
                        />
                        <SkiaText x={p.textX} y={p.pillY + 9} text={p.text} font={pillFont} color="#FFFFFF" />
                      </Group>
                    ))}
                    {overflow > 0 && (
                      <SkiaText
                        x={ROLES_COL_WIDTH - overflowTextW - 3}
                        y={rowY + ROW_HEIGHT - 5}
                        text={overflowText}
                        font={pillFont}
                        color="#4A6FA5"
                      />
                    )}
                  </Group>
                );
              })}
            </Canvas>
          </View>
        </ScrollView>
      </NativeViewGestureHandler>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: LIST_PADDING,
    backgroundColor: '#F5F5F5',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 2,
  },
  chevronBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  monthText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.text,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  dataRow: {
    flexDirection: 'row',
  },
});

export default SkiaListView;
