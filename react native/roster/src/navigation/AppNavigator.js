import React from 'react';
import { View } from 'react-native';
import { createStackNavigator } from '@react-navigation/stack';

// Modals
import AddNewWorkerModal from '../modals/AddNewWorkerModal';
import EditWorkerModal from '../modals/EditWorkerModal';
import AddNewSkillModal from '../modals/AddNewSkillModal';
import EditSkillModal from '../modals/EditSkillModal';

const Stack = createStackNavigator();

// Invisible base screen for modals to sit on top of
const BaseScreen = () => <View style={{ flex: 1 }} />;

const AppNavigator = () => {
  return (
    <Stack.Navigator
      initialRouteName="Base"
      screenOptions={{
        headerShown: false,
      }}
    >
      {/* Base screen - invisible backing for modals */}
      <Stack.Screen
        name="Base"
        component={BaseScreen}
        options={{
          cardStyle: { backgroundColor: 'transparent' },
        }}
      />

      {/* Modal Screens - transparent overlays */}
      <Stack.Screen
        name="AddNewWorkerModal"
        component={AddNewWorkerModal}
        options={{
          presentation: 'transparentModal',
          cardStyle: { backgroundColor: 'transparent' },
          animationEnabled: false,
        }}
      />
      <Stack.Screen
        name="EditWorkerModal"
        component={EditWorkerModal}
        options={{
          presentation: 'transparentModal',
          cardStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen
        name="AddNewSkillModal"
        component={AddNewSkillModal}
        options={{
          presentation: 'transparentModal',
          cardStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen
        name="EditSkillModal"
        component={EditSkillModal}
        options={{
          presentation: 'transparentModal',
          cardStyle: { backgroundColor: 'transparent' },
        }}
      />
    </Stack.Navigator>
  );
};

export default AppNavigator;
