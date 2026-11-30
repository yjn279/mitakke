import Constants from 'expo-constants';
import { SymbolView } from 'expo-symbols';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { lang, strings } from '../i18n';
import { pagesFor } from '../lib/links';
import { useTutorial } from './TutorialContext';
import { fontSize, iconButtonSize, radius, spacing, palette } from '../theme';

const VERSION = Constants.expoConfig?.version;
if (!VERSION) throw new Error('version is missing from the app config');

/** How to add the app to the share sheet, the policy and support links, and the version. */
export function AboutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const pages = pagesFor(lang);
  const about = strings.about;
  const tutorial = useTutorial();

  const link = (label: string, url: string) => (
    <Pressable
      onPress={() => Linking.openURL(url)}
      accessibilityRole="link"
      style={[styles.row, { backgroundColor: palette.line }]}>
      <Text style={[styles.body, { color: palette.text }]}>{label}</Text>
      <SymbolView name="arrow.up.right" size={14} tintColor={palette.textSecondary} />
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: palette.paper }} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {about.title}
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={strings.close}
            style={styles.close}>
            <SymbolView name="xmark" size={16} tintColor={palette.textSecondary} />
          </Pressable>
        </View>
        <Text style={[styles.heading, { color: palette.text }]}>{about.shareHeading}</Text>
        {about.steps.map((step, index) => (
          <Text key={step} style={[styles.body, { color: palette.textSecondary }]}>
            {`${index + 1}. ${step}`}
          </Text>
        ))}
        <Pressable
          onPress={tutorial.open}
          accessibilityRole="button"
          style={[styles.row, { backgroundColor: palette.accent }]}>
          <Text style={[styles.body, { color: palette.onAccent }]}>{about.replay}</Text>
        </Pressable>
        <View style={styles.links}>
          {link(about.privacy, pages.privacy)}
          {link(about.support, pages.support)}
        </View>
        <Text style={[styles.version, { color: palette.textSecondary }]}>{`${about.version} ${VERSION}`}</Text>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xlarge, gap: spacing.medium },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: fontSize.appName, fontWeight: '600' },
  close: { width: iconButtonSize, height: iconButtonSize, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: fontSize.photoTitle, fontWeight: '600', marginTop: spacing.large },
  body: { fontSize: fontSize.photoTitle },
  links: { gap: spacing.medium, marginTop: spacing.xlarge },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.memo,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.large,
  },
  version: { fontSize: fontSize.caption, marginTop: spacing.xlarge },
});
