import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';

import { Fonts } from '@/constants/theme';
import { schoolColors } from '@/components/school-ui';

export function VideoPlayback({ uri, title }: { uri: string; title: string }) {
  const player = useVideoPlayer(uri, (videoPlayer) => {
    videoPlayer.loop = false;
  });
  const [visible, setVisible] = useState(false);

  if (!visible) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`تشغيل الفيديو: ${title}`}
        onPress={() => {
          setVisible(true);
          player.play();
        }}
        style={styles.playButton}>
        <Text style={styles.playIcon}>▶</Text>
        <Text style={styles.playLabel}>تشغيل الفيديو</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.playerWrap}>
      <VideoView
        player={player}
        nativeControls
        fullscreenOptions={{ enable: true }}
        style={styles.video}
        contentFit="contain"
      />
      <Pressable onPress={() => player.pause()} style={styles.pauseButton}>
        <Text style={styles.pauseText}>إيقاف مؤقت</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  playButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 12,
    backgroundColor: schoolColors.primary,
    marginTop: 10,
  },
  playIcon: {
    color: schoolColors.lime,
    fontSize: 13,
  },
  playLabel: {
    color: '#ffffff',
    fontFamily: Fonts.semiBold,
    fontSize: 11,
  },
  playerWrap: {
    marginTop: 10,
  },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
    backgroundColor: '#0d1d2c',
  },
  pauseButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  pauseText: {
    color: schoolColors.accent,
    fontFamily: Fonts.medium,
    fontSize: 10,
  },
});
