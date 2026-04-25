import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Clipboard,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getLogs, clearLogs, subscribeToLogs } from '../utils/consoleCapture';
import BackChevron from '../components/BackChevron';

const ConsoleViewer = ({ navigation }) => {
  const [logs, setLogs] = useState(getLogs());

  useEffect(() => {
    // Subscribe to log updates
    const unsubscribe = subscribeToLogs((newLogs) => {
      setLogs([...newLogs]);
    });

    return unsubscribe;
  }, []);

  const handleCopyAll = () => {
    const allText = logs.map(log =>
      `[${log.timestamp}] ${log.type.toUpperCase()}: ${log.message}`
    ).join('\n\n');

    Clipboard.setString(allText);
    Alert.alert('Sikeres', 'Minden log másolva a vágólapra');
  };

  const handleCopyOne = (log) => {
    const text = `[${log.timestamp}] ${log.type.toUpperCase()}: ${log.message}`;
    Clipboard.setString(text);
    Alert.alert('Sikeres', 'Log másolva a vágólapra');
  };

  const handleClear = () => {
    Alert.alert(
      'Logok törlése',
      'Biztosan törölni szeretnéd az összes logot?',
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: () => clearLogs(),
        },
      ]
    );
  };

  const getLogColor = (type) => {
    switch (type) {
      case 'error':
        return COLORS.error;
      case 'warn':
        return COLORS.warning;
      case 'info':
        return COLORS.info;
      default:
        return COLORS.text;
    }
  };

  const renderLog = ({ item }) => (
    <TouchableOpacity
      style={styles.logItem}
      onPress={() => handleCopyOne(item)}
      activeOpacity={0.7}
    >
      <View style={styles.logHeader}>
        <Text style={[styles.logType, { color: getLogColor(item.type) }]}>
          {item.type.toUpperCase()}
        </Text>
        <Text style={styles.timestamp}>{item.timestamp}</Text>
      </View>
      <Text style={styles.logMessage} selectable>
        {item.message}
      </Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Console Logok</Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={handleClear}
          >
            <Ionicons name="trash-outline" size={24} color={COLORS.error} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={handleCopyAll}
          >
            <Ionicons name="copy-outline" size={24} color={COLORS.worldBlue} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Logs list */}
      {logs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Nincsenek logok</Text>
        </View>
      ) : (
        <FlatList
          data={[...logs].reverse()} // Show newest first
          renderItem={renderLog}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContent}
          initialNumToRender={20}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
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
  headerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  headerButton: {
    padding: 8,
  },
  listContent: {
    padding: 12,
  },
  logItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.worldBlue,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  logType: {
    fontSize: 12,
    fontWeight: '700',
  },
  timestamp: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  logMessage: {
    fontSize: 14,
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
});

export default ConsoleViewer;
