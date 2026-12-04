// React Native: https://github.com/louaySleman/react-native-glass-tabs
// Flutter eşdeğeri: https://pub.dev/packages/glassy_ui_ios
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { GlassTabs } from 'react-native-glass-tabs';

export function SarmalNavigator({ screens }: { screens: any }) {
  return (
    <NavigationContainer>
      <GlassTabs
        glassEffect="liquid"
        hapticsEnabled
        primaryColor="#0F766E"
        tabs={[
          { name: 'Today', title: 'Bugün', component: screens.Today },
          { name: 'Story', title: 'Hikâye', component: screens.Story },
          { name: 'Speak', title: 'Konuş', component: screens.Speak },
          { name: 'Vault', title: 'Depo', component: screens.Vault },
          { name: 'Pocket', title: 'Cep', component: screens.Pocket },
        ]}
      />
    </NavigationContainer>
  );
}
