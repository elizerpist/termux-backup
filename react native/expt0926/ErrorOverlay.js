import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

let globalErrorHandler = null;

// Error overlay component
export const ErrorOverlay = () => {
  const [error, setError] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    globalErrorHandler = (errorInfo) => {
      setError(errorInfo);
      setVisible(true);
    };

    // Listen for global errors
    const originalErrorHandler = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      globalErrorHandler({
        message: error.message,
        stack: error.stack,
        isFatal
      });
      originalErrorHandler(error, isFatal);
    });

    return () => {
      ErrorUtils.setGlobalHandler(originalErrorHandler);
      globalErrorHandler = null;
    };
  }, []);

  const closeError = () => {
    setVisible(false);
    setError(null);
  };

  if (!visible || !error) {
    return null;
  }

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>⚠️ Runtime Error</Text>
          <TouchableOpacity onPress={closeError} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
        
        <ScrollView style={styles.content}>
          <Text style={styles.message}>{error.message}</Text>
          {error.stack && (
            <View style={styles.stackContainer}>
              <Text style={styles.stackTitle}>Stack Trace:</Text>
              <Text style={styles.stack}>{error.stack}</Text>
            </View>
          )}
        </ScrollView>
        
        <View style={styles.footer}>
          <TouchableOpacity onPress={closeError} style={styles.dismissButton}>
            <Text style={styles.dismissText}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
};

// Function to show errors programmatically
export const showError = (errorInfo) => {
  if (globalErrorHandler) {
    globalErrorHandler(errorInfo);
  }
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    zIndex: 9999, // Above everything including bottom nav (200)
  },
  
  container: {
    flex: 1,
    backgroundColor: '#d73027',
    marginTop: 50,
    marginBottom: 100, // Leave space above bottom nav (80px height + margin)
    marginHorizontal: 20,
    borderRadius: 12,
    overflow: 'hidden',
  },
  
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#b71c1c',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  
  closeButton: {
    padding: 4,
  },
  
  content: {
    flex: 1,
    padding: 16,
  },
  
  message: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
    lineHeight: 22,
  },
  
  stackContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 8,
    padding: 12,
  },
  
  stackTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  
  stack: {
    color: '#ffcdd2',
    fontSize: 12,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  
  dismissButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
  },
  
  dismissText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});