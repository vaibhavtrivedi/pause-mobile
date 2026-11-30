import { useCallback, useEffect, useRef, useState } from "react";
import {
  CustomBreathingRoutine,
  getCustomRoutines,
} from "../lib/customBreathing";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  BREATHING_TECHNIQUES,
  BreathingPattern,
  BreathingTechniqueId,
} from "../lib/breathingTechniques";
import * as Haptics from "expo-haptics";

import {
  loadPreferences,
  UserPreferences,
  OrbTheme,
  DEFAULT_PREFERENCES,
} from "../lib/preferences";

import { applyAudioPreferences, AudioEffects } from "../lib/audio";

import type { ColorValue } from "react-native";


type Phase = "inhale" | "holdIn" | "exhale" | "holdOut";

const PHASE_LABELS: Record<Phase, string> = {
  inhale: "Breathe in gently",
  holdIn: "Stay comfortably still",
  exhale: "Breathe out slowly",
  holdOut: "Rest before the next breath",
};

const PHASE_HINTS: Record<Phase, string> = {
  inhale: "Let the light grow.",
  holdIn: "Keep the light gently expanded.",
  exhale: "Let the light soften.",
  holdOut: "Relax before your next breath.",
};

const DEFAULT_PATTERN: BreathingPattern = {
  inhale: 4,
  holdAfterInhale: 0,
  exhale: 6,
  holdAfterExhale: 0,
};

const THEMES: Record<
  OrbTheme,
  {
    background: readonly [ColorValue, ColorValue, ...ColorValue[]];
    primary: string;
    secondary: string;
    core: string;
    glow: string;
    particle: string;
    label: string;
  }
> = {
  energy: {
    // Orbital Ring
    background: ["#050D1D", "#101F3B", "#172D4D"],
    primary: "#4B91C9",
    secondary: "#8BD8F5",
    core: "#F0FCFF",
    glow: "#65CFFF",
    particle: "#C5F2FF",
    label: "ORBITAL RING",
  },

  aurora: {
    background: ["#100B35", "#24145B", "#42206F"],
    primary: "#A66DC5",
    secondary: "#F0A9D5",
    core: "#FFF0D9",
    glow: "#E99BD7",
    particle: "#FFD5F0",
    label: "BREATHING LOTUS",
  },

  ripple: {
    background: ["#07192B", "#103B55", "#142F4A"],
    primary: "#327DAB",
    secondary: "#7ACCEB",
    core: "#D8F6FF",
    glow: "#72D7FF",
    particle: "#B8F0FF",
    label: "WATER RIPPLE",
  },

  solar: {
    background: ["#171329", "#392849", "#493044"],
    primary: "#A66A3C",
    secondary: "#F0B66B",
    core: "#FFF0C7",
    glow: "#FFC36F",
    particle: "#FFE2A8",
    label: "SOLAR GLOW",
  },
};

const PARTICLES = [
  { x: -105, y: -75, size: 5 },
  { x: 100, y: -100, size: 4 },
  { x: -125, y: 35, size: 3 },
  { x: 115, y: 45, size: 5 },
  { x: -70, y: 105, size: 4 },
  { x: 75, y: 115, size: 3 },
  { x: 0, y: -125, size: 4 },
  { x: 130, y: -30, size: 3 },
];

type LotusPetalProps = {
  path: string;
  gradientId: string;
  transform: any;
  fillStart?: string;
  fillMiddle?: string;
  fillEnd?: string;
  stroke?: string;
  opacity?: number;
};

function LotusPetal({
  path,
  gradientId,
  transform,
  fillStart = "#F8D9FF",
  fillMiddle = "#A77BFF",
  fillEnd = "#6845D8",
  stroke = "#F4D5FF",
  opacity = 1,
}: LotusPetalProps) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: 280,
        height: 280,
        alignItems: "center",
        justifyContent: "center",
        transform,
      }}
    >
      <Svg width={280} height={280} viewBox="0 0 280 280">
        <Defs>
          <SvgGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <Stop offset="0" stopColor={fillStart} stopOpacity="0.98" />
            <Stop offset="0.48" stopColor={fillMiddle} stopOpacity="0.85" />
            <Stop offset="1" stopColor={fillEnd} stopOpacity="0.72" />
          </SvgGradient>
        </Defs>

        {/* Soft shadow beneath the petal */}
        <Path
          d={path}
          fill="#32145F"
          opacity={0.22}
          transform="translate(0 5)"
        />

        <Path
          d={path}
          fill={`url(#${gradientId})`}
          stroke={stroke}
          strokeWidth={2}
          opacity={opacity}
          strokeLinejoin="round"
        />

        {/* Delicate luminous highlight */}
        <Path
          d={path}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.4}
          opacity={0.38}
          transform="translate(-1 -1)"
        />
      </Svg>
    </Animated.View>
  );
}

export default function Breathing() {
  // ========================================
  // ROUTE PARAMETERS
  // ========================================

  const params = useLocalSearchParams<{
    technique?: string;
    customRoutineId?: string;
  }>();

  const selectedTechniqueId = (params.technique ||
    "slow") as BreathingTechniqueId;

  const selectedTechnique =
    BREATHING_TECHNIQUES.find((item) => item.id === selectedTechniqueId) ||
    BREATHING_TECHNIQUES.find((item) => item.id === "slow")!;

  const breathingPattern = selectedTechnique.pattern || DEFAULT_PATTERN;

  // ========================================
  // CUSTOM ROUTINE LOADING
  // ========================================

  const [customRoutine, setCustomRoutine] =
    useState<CustomBreathingRoutine | null>(null);

  const [customRoutineLoaded, setCustomRoutineLoaded] = useState(
    !params.customRoutineId,
  );

  useEffect(() => {
    let active = true;

    async function loadCustomRoutine() {
      if (!params.customRoutineId) {
        setCustomRoutineLoaded(true);
        return;
      }

      setCustomRoutineLoaded(false);

      try {
        const routines = await getCustomRoutines();

        const savedRoutine = routines.find(
          (item) => item.id === params.customRoutineId,
        );

        if (active && savedRoutine) {
          setCustomRoutine(savedRoutine);
        }
      } catch (error) {
        console.warn("Could not load custom breathing routine:", error);
      } finally {
        if (active) {
          setCustomRoutineLoaded(true);
        }
      }
    }

    loadCustomRoutine();

    return () => {
      active = false;
    };
  }, [params.customRoutineId]);

  // ========================================
  // ACTIVE BREATHING CONFIGURATION
  // ========================================

  const activePattern = customRoutine?.pattern || breathingPattern;

  const activeTechniqueName = customRoutine?.name || selectedTechnique.name;

  const activeCycles = customRoutine?.cycles || selectedTechnique.cycles;

  const SESSION_SECONDS =
    (activePattern.inhale +
      activePattern.holdAfterInhale +
      activePattern.exhale +
      activePattern.holdAfterExhale) *
    activeCycles;

  const sessionDurationLabel =
    SESSION_SECONDS % 60 === 0
      ? `${SESSION_SECONDS / 60} minute${SESSION_SECONDS / 60 === 1 ? "" : "s"}`
      : `${Math.floor(SESSION_SECONDS / 60)} min ${Math.round(SESSION_SECONDS % 60)} sec`;

  // ========================================
  // STATE
  // ========================================

  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);

  const [loaded, setLoaded] = useState(false);
  const [orbReady, setOrbReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);
  const [finished, setFinished] = useState(false);

  const scale = useRef(new Animated.Value(0.82)).current;
  const glow = useRef(new Animated.Value(0.25)).current;
  const particleMotion = useRef(new Animated.Value(0)).current;
  const particleOpacity = particleMotion.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.45, 1, 0.45],
  });
  // One shared breathing value drives independent petal movements.
  const petalOpen = useRef(new Animated.Value(0.72)).current;

  const topPetalScale = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: [0.88, 1.08],
  });

  const leftPetalScale = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: [0.92, 1.08],
  });

  const rightPetalScale = leftPetalScale;

  const leftPetalRotation = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: ["-2deg", "-11deg"],
  });

  const rightPetalRotation = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: ["2deg", "11deg"],
  });

  const middleLeftRotation = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: ["-1deg", "-7deg"],
  });

  const middleRightRotation = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: ["1deg", "7deg"],
  });

  const frontPetalScale = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: [0.94, 1.06],
  });

  const bottomPetalScale = petalOpen.interpolate({
    inputRange: [0.72, 1],
    outputRange: [0.92, 1.06],
  });

  const cycle = useRef<Animated.CompositeAnimation | null>(null);

  const [currentPhase, setCurrentPhase] = useState<Phase>("inhale");

  const phaseRef = useRef<Phase>("inhale");

  const phaseRemainingMsRef = useRef(breathingPattern.inhale * 1000);

  const phaseStartedAtRef = useRef(0);

  const elapsedRef = useRef(0);
  const runningRef = useRef(true);
  const finishedRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const lastPhase = useRef<Phase>("inhale");
  const completionPlayed = useRef(false);

  const theme = THEMES[preferences.orbTheme] || THEMES.energy;

  // ========================================
  // THEME ANIMATION VALUES
  // ========================================

  const themeRotation = particleMotion.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const reverseRotation = particleMotion.interpolate({
    inputRange: [0, 1],
    outputRange: ["360deg", "0deg"],
  });

  const rippleOpacity = particleMotion.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.65, 0.3, 0.02],
  });

  const energyHighlightX = particleMotion.interpolate({
    inputRange: [0, 1],
    outputRange: [-13, 13],
  });

  const energyHighlightY = particleMotion.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 10],
  });

  const energyPulse = particleMotion.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.65, 1, 0.65],
  });

  // ========================================
  // PREFERENCES
  // ========================================

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function loadSettings() {
        try {
          const saved = await loadPreferences();

          if (!active) return;

          setPreferences(saved);
          reducedMotionRef.current = saved.reducedMotion;

          await applyAudioPreferences(saved);

          if (active) {
            setLoaded(true);
          }
        } catch (error) {
          console.warn("Could not load preferences:", error);

          if (active) {
            setLoaded(true);
          }
        }
      }

      loadSettings();

      return () => {
        active = false;
      };
    }, []),
  );

  // ========================================
  // PHASE HELPERS
  // ========================================

  const getPhaseDuration = useCallback(
    (phase: Phase): number => {
      switch (phase) {
        case "inhale":
          return activePattern.inhale * 1000;

        case "holdIn":
          return activePattern.holdAfterInhale * 1000;

        case "exhale":
          return activePattern.exhale * 1000;

        case "holdOut":
          return activePattern.holdAfterExhale * 1000;
      }
    },
    [activePattern],
  );

  const getNextPhase = useCallback(
    (phase: Phase): Phase => {
      const phases: Phase[] = ["inhale", "holdIn", "exhale", "holdOut"];

      let index = phases.indexOf(phase);

      for (let i = 0; i < phases.length; i++) {
        index = (index + 1) % phases.length;

        if (getPhaseDuration(phases[index]) > 0) {
          return phases[index];
        }
      }

      return "inhale";
    },
    [getPhaseDuration],
  );

  // ========================================
  // ANIMATION CONTROL
  // ========================================

  const stopAnimation = useCallback(() => {
    if (cycle.current && phaseStartedAtRef.current) {
      const elapsedMs = Date.now() - phaseStartedAtRef.current;

      phaseRemainingMsRef.current = Math.max(
        0,
        phaseRemainingMsRef.current - elapsedMs,
      );
    }

    cycle.current?.stop();
    cycle.current = null;
    phaseStartedAtRef.current = 0;
  }, []);

  // Initialise the breathing session once the custom
  // routine has been loaded.

  useEffect(() => {
    if (!customRoutineLoaded) return;

    stopAnimation();

    phaseRef.current = "inhale";
    setCurrentPhase("inhale");

    phaseRemainingMsRef.current = activePattern.inhale * 1000;

    phaseStartedAtRef.current = 0;

    elapsedRef.current = 0;
    setElapsed(0);

    scale.setValue(0.82);
    glow.setValue(0.25);
    particleMotion.setValue(0);
    petalOpen.setValue(0.72);

    runningRef.current = true;
    finishedRef.current = false;

    setRunning(true);
    setFinished(false);

    lastPhase.current = "inhale";
    completionPlayed.current = false;
  }, [
    customRoutineLoaded,
    customRoutine,
    stopAnimation,
    activePattern,
    scale,
    glow,
    particleMotion,
  ]);

  const startOrbAnimation = useCallback(() => {
    if (
      !runningRef.current ||
      finishedRef.current ||
      !loaded ||
      !orbReady ||
      !customRoutineLoaded
    ) {
      return;
    }

    const phase = phaseRef.current;
    const duration = getPhaseDuration(phase);

    if (duration <= 0) {
      phaseRef.current = getNextPhase(phase);
      setCurrentPhase(phaseRef.current);

      phaseRemainingMsRef.current = getPhaseDuration(phaseRef.current);

      startOrbAnimation();
      return;
    }

    const isInhale = phase === "inhale";
    const isExhale = phase === "exhale";
    const isHold = phase === "holdIn" || phase === "holdOut";

    const remainingDuration = Math.max(
      1,
      Math.min(phaseRemainingMsRef.current, duration),
    );

    const animationProgress = 1 - remainingDuration / duration;

    const fromScale = isInhale
      ? 0.82 + animationProgress * 0.3
      : isExhale
        ? 1.12 - animationProgress * 0.3
        : phase === "holdIn"
          ? 1.12
          : 0.82;

    const toScale = isInhale ? 1.12 : isExhale ? 0.82 : fromScale;

    const fromGlow = isInhale
      ? 0.25 + animationProgress * 0.65
      : isExhale
        ? 0.9 - animationProgress * 0.65
        : phase === "holdIn"
          ? 0.9
          : 0.25;

    const toGlow = isInhale ? 0.9 : isExhale ? 0.25 : fromGlow;
    const fromPetalOpen = isInhale
      ? 0.72 + animationProgress * 0.28
      : isExhale
        ? 1 - animationProgress * 0.28
        : phase === "holdIn"
          ? 1
          : 0.72;

    const toPetalOpen = isInhale ? 1 : isExhale ? 0.72 : fromPetalOpen;

    petalOpen.setValue(fromPetalOpen);

    scale.setValue(fromScale);
    glow.setValue(fromGlow);

    if (!isHold) {
      particleMotion.setValue(
        isInhale ? animationProgress * 0.4 : 0.4 + animationProgress * 0.6,
      );
    }

    phaseStartedAtRef.current = Date.now();

    const animations: Animated.CompositeAnimation[] = [
      Animated.timing(scale, {
        toValue: toScale,
        duration: remainingDuration,
        easing: isHold ? Easing.linear : Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),

      Animated.timing(glow, {
        toValue: toGlow,
        duration: remainingDuration,
        easing: isHold ? Easing.linear : Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(petalOpen, {
        toValue: toPetalOpen,
        duration: remainingDuration,
        easing: isHold ? Easing.linear : Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    ];

    if (!reducedMotionRef.current && !isHold) {
      animations.push(
        Animated.timing(particleMotion, {
          toValue: isInhale ? 0.4 : 1,
          duration: remainingDuration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      );
    }

    const animation = Animated.parallel(animations);

    cycle.current = animation;

    animation.start(({ finished: completed }) => {
      cycle.current = null;
      phaseStartedAtRef.current = 0;

      if (!completed || !runningRef.current || finishedRef.current) {
        return;
      }

      const nextPhase = getNextPhase(phaseRef.current);

      phaseRef.current = nextPhase;
      setCurrentPhase(nextPhase);

      phaseRemainingMsRef.current = getPhaseDuration(nextPhase);

      startOrbAnimation();
    });
  }, [
    loaded,
    orbReady,
    customRoutineLoaded,
    scale,
    glow,
    particleMotion,
    getPhaseDuration,
    getNextPhase,
    petalOpen,
  ]);

  // ========================================
  // ANIMATION START / PAUSE
  // ========================================

  useEffect(() => {
    if (!loaded || !customRoutineLoaded || !orbReady || !running || finished) {
      stopAnimation();
      return;
    }

    let firstFrame = 0;
    let secondFrame = 0;

    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        startOrbAnimation();
      });
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      stopAnimation();
    };
  }, [
    loaded,
    customRoutineLoaded,
    orbReady,
    running,
    finished,
    startOrbAnimation,
    stopAnimation,
  ]);

  // ========================================
  // SESSION TIMER
  // ========================================

  useEffect(() => {
    if (!loaded || !customRoutineLoaded || !running || finished) {
      return;
    }

    const timer = setInterval(() => {
      setElapsed((previous) => {
        const next = previous + 1;

        elapsedRef.current = next;

        if (next >= SESSION_SECONDS) {
          finishedRef.current = true;
          runningRef.current = false;

          setRunning(false);
          setFinished(true);

          return SESSION_SECONDS;
        }

        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loaded, customRoutineLoaded, running, finished, SESSION_SECONDS]);

  // ========================================
  // BREATHING PHASE FEEDBACK
  // ========================================

  useEffect(() => {
    if (
      loaded &&
      running &&
      currentPhase !== lastPhase.current &&
      preferences.hapticsEnabled
    ) {
      Haptics.selectionAsync().catch(() => { });
    }

    lastPhase.current = currentPhase;
  }, [currentPhase, loaded, running, preferences.hapticsEnabled]);

  // ========================================
  // SESSION CONTROLS
  // ========================================

  const togglePause = () => {
    if (runningRef.current) {
      runningRef.current = false;

      setRunning(false);
      stopAnimation();
    } else {
      runningRef.current = true;

      setRunning(true);
    }
  };

  const reset = () => {
    stopAnimation();

    elapsedRef.current = 0;
    runningRef.current = true;
    finishedRef.current = false;

    setElapsed(0);
    setFinished(false);
    setRunning(true);

    phaseRef.current = "inhale";
    setCurrentPhase("inhale");

    phaseRemainingMsRef.current = activePattern.inhale * 1000;

    phaseStartedAtRef.current = 0;

    particleMotion.setValue(0);
    petalOpen.setValue(0.72);
    lastPhase.current = "inhale";
    completionPlayed.current = false;

    scale.setValue(0.82);
    glow.setValue(0.25);
  };

  const leave = () => {
    stopAnimation();
    router.replace("/choose");
  };

  // ========================================
  // COMPLETION
  // ========================================

  useEffect(() => {
    if (finished && !completionPlayed.current) {
      completionPlayed.current = true;
      AudioEffects.completion();
    }
  }, [finished]);

  useEffect(() => {
    return () => {
      stopAnimation();
      particleMotion.stopAnimation();
    };
  }, [stopAnimation, particleMotion]);

  useEffect(() => {
    if (preferences.orbTheme !== "aurora") return;

    const shimmer = Animated.loop(
      Animated.sequence([
        Animated.timing(particleMotion, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(particleMotion, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ]),
    );

    shimmer.start();

    return () => {
      shimmer.stop();
      particleMotion.stopAnimation();
      particleMotion.setValue(0);
    };
  }, [preferences.orbTheme, particleMotion]);

  // ========================================
  // DISPLAY VALUES
  // ========================================

  const remaining = Math.max(0, SESSION_SECONDS - elapsed);

  const progress = SESSION_SECONDS > 0 ? elapsed / SESSION_SECONDS : 0;

  // ========================================
  // LOADING
  // ========================================

  if (!loaded || !customRoutineLoaded) {
    return <LinearGradient colors={theme.background} style={styles.page} />;
  }

  // ========================================
  // COMPLETION SCREEN
  // ========================================

  if (finished) {
    return (
      <LinearGradient colors={theme.background} style={styles.page}>
        <View style={styles.center}>
          <Text style={styles.completionStar}>✦</Text>

          <Text style={styles.title}>You made space for calm.</Text>

          <Text style={styles.subtitle}>
            You completed {activeTechniqueName}.{"\n"}
            Notice how you feel. There is no right answer.
          </Text>

          <Pressable
            style={styles.primary}
            onPress={() =>
              router.replace({
                pathname: "/complete",
                params: {
                  activity: activeTechniqueName,
                  duration: String(SESSION_SECONDS),
                },
              })
            }
          >
            <Text style={styles.primaryText}>CONTINUE →</Text>
          </Pressable>

          <Pressable onPress={reset} style={styles.secondary}>
            <Text style={styles.secondaryText}>Repeat breathing</Text>
          </Pressable>
        </View>
      </LinearGradient>
    );
  }

  // ========================================
  // MAIN EXPERIENCE
  // ========================================

  return (
    <LinearGradient colors={theme.background} style={styles.page}>
      <View style={styles.header}>
        <Pressable onPress={leave}>
          <Text style={styles.back}>‹ EXIT</Text>
        </Pressable>

        <Text style={styles.themeLabel}>{theme.label}</Text>

        <Pressable onPress={() => router.push("/preferences")}>
          <Text style={styles.settings}>⚙</Text>
        </Pressable>
      </View>

      <View style={styles.center}>
        <Text style={styles.eyebrow}>PAUSE · BREATHING EXPERIENCE</Text>

        <Text style={styles.title}>{activeTechniqueName}</Text>

        <Text style={styles.subtitle}>
          {customRoutine
            ? "Your personalised breathing rhythm."
            : selectedTechnique.subtitle}
        </Text>

        {/* THEME-SPECIFIC ORB STAGE */}

        <View style={styles.orbStage} onLayout={() => setOrbReady(true)}>
          {!preferences.reducedMotion && (
            <Animated.View
              style={[
                styles.outerGlow,
                {
                  backgroundColor: theme.glow,
                  opacity: glow.interpolate({
                    inputRange: [0.25, 0.9],
                    outputRange: [0.1, 0.3],
                  }),
                  transform: [{ scale }],
                },
              ]}
            />
          )}

          {/* ENERGY THEME */}

          {preferences.orbTheme === "energy" && (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.energyHalo,
                  {
                    opacity: preferences.reducedMotion ? 0.45 : energyPulse,
                    transform: [{ scale }],
                  },
                ]}
              />

              <Animated.View
                pointerEvents="none"
                style={[
                  styles.energyOrbit,
                  styles.energyOrbitOuter,
                  {
                    borderColor: "#75BFFF",
                    opacity: 0.55,
                    transform: [
                      {
                        rotate: preferences.reducedMotion
                          ? "0deg"
                          : themeRotation,
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.energyOrbitNode} />
              </Animated.View>

              <Animated.View
                pointerEvents="none"
                style={[
                  styles.energyOrbit,
                  styles.energyOrbitInner,
                  {
                    borderColor: "#C0E7FF",
                    opacity: 0.65,
                    transform: [
                      {
                        rotate: preferences.reducedMotion
                          ? "0deg"
                          : reverseRotation,
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.energyOrbitNodeSmall} />
              </Animated.View>

              {PARTICLES.map((particle, index) => (
                <Animated.View
                  key={index}
                  pointerEvents="none"
                  style={[
                    styles.energyParticle,
                    {
                      width: particle.size + 2,
                      height: particle.size + 2,
                      left: "50%",
                      top: "50%",
                      backgroundColor: theme.particle,
                      opacity: preferences.reducedMotion
                        ? 0.5
                        : particleMotion.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.2, 1],
                        }),
                      transform: [
                        { translateX: particle.x },
                        {
                          translateY: preferences.reducedMotion
                            ? particle.y
                            : particleMotion.interpolate({
                              inputRange: [0, 1],
                              outputRange: [particle.y, particle.y - 20],
                            }),
                        },
                      ],
                    },
                  ]}
                />
              ))}

              <Animated.View
                style={[
                  styles.energyOrbAssembly,
                  {
                    transform: [{ scale }],
                  },
                ]}
              >
                {/* Outer luminous core */}
                <View
                  style={{
                    width: 150,
                    height: 150,
                    borderRadius: 100,
                    borderWidth: 1,
                    borderColor: "rgba(139,216,245,0.55)",
                    backgroundColor: "rgba(75,145,201,0.10)",
                    alignItems: "center",
                    justifyContent: "center",
                    shadowColor: "#65CFFF",
                    shadowOpacity: 0.8,
                    shadowRadius: 28,
                    elevation: 18,
                  }}
                >
                  {/* Inner orbital ring */}
                  <View
                    style={{
                      position: "absolute",
                      width: 126,
                      height: 126,
                      borderRadius: 70,
                      borderWidth: 2,
                      borderColor: "rgba(139,216,245,0.65)",
                    }}
                  />

                  {/* Central energy nucleus */}
                  <LinearGradient
                    colors={["#F0FCFF", "#8BD8F5", "#2876B8", "#102D55"]}
                    locations={[0, 0.25, 0.7, 1]}
                    style={{
                      width: 94,
                      height: 94,
                      borderRadius: 55,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 1.5,
                      borderColor: "rgba(220,248,255,0.85)",
                      overflow: "hidden",
                      shadowColor: "#65CFFF",
                      shadowOpacity: 1,
                      shadowRadius: 22,
                      elevation: 16,
                    }}
                  >
                    {/* Bright central energy point */}
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 20,
                        backgroundColor: "#FFFFFF",
                        opacity: 0.95,
                        shadowColor: "#FFFFFF",
                        shadowOpacity: 1,
                        shadowRadius: 18,
                        elevation: 15,
                      }}
                    />

                    {/* Subtle surface reflection */}
                    <View
                      style={{
                        position: "absolute",
                        top: 12,
                        left: 22,
                        width: 30,
                        height: 13,
                        borderRadius: 20,
                        backgroundColor: "rgba(255,255,255,0.55)",
                        transform: [{ rotate: "-35deg" }],
                      }}
                    />
                  </LinearGradient>

                  {/* Small orbit markers */}
                  <View
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 27,
                      width: 8,
                      height: 8,
                      borderRadius: 5,
                      backgroundColor: "#FFFFFF",
                      shadowColor: "#8BD8F5",
                      shadowOpacity: 1,
                      shadowRadius: 10,
                      elevation: 8,
                    }}
                  />

                  <View
                    style={{
                      position: "absolute",
                      bottom: 18,
                      left: 18,
                      width: 6,
                      height: 6,
                      borderRadius: 4,
                      backgroundColor: "#8BD8F5",
                    }}
                  />
                </View>
              </Animated.View>
            </>
          )}

          {/* AURORA THEME */}

          {/* BREATHING LOTUS THEME */}

          {preferences.orbTheme === "aurora" && (
            <View
              style={{
                width: 280,
                height: 280,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* Background aura */}
              {/* Deep purple ambient atmosphere */}
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: 280,
                  height: 280,
                  borderRadius: 140,
                  backgroundColor: "#32105F",
                  opacity: 0.45,
                }}
              />

              {/* Breathing-responsive violet aura */}
              <Animated.View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: 250,
                  height: 250,
                  borderRadius: 130,
                  backgroundColor: "#B76BFF",
                  opacity: glow.interpolate({
                    inputRange: [0.25, 0.9],
                    outputRange: [0.08, 0.24],
                  }),
                  shadowColor: "#C77BFF",
                  shadowOpacity: 0.8,
                  shadowRadius: 45,
                  elevation: 16,
                }}
              />

              {/* Soft central lavender illumination */}
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: 190,
                  height: 190,
                  borderRadius: 100,
                  backgroundColor: "#8052C8",
                  opacity: 0.12,
                }}
              />

              {/* Outer decorative rings */}
              <Svg
                width={280}
                height={280}
                viewBox="0 0 280 280"
                style={{ position: "absolute" }}
              >
                <Circle
                  cx="140"
                  cy="140"
                  r="126"
                  fill="none"
                  stroke="#D99AFF"
                  strokeWidth="1"
                  opacity="0.35"
                />

                <Circle
                  cx="140"
                  cy="140"
                  r="116"
                  fill="none"
                  stroke="#FFB7E8"
                  strokeWidth="1"
                  opacity="0.2"
                />
              </Svg>

              {/* Rear centre petal */}
              <LotusPetal
                gradientId="lotusTop"
                path="M140 153 C103 111 105 54 140 12 C175 54 177 111 140 153Z"
                transform={[{ scaleY: topPetalScale }]}
              />

              {/* Rear left petal */}
              <LotusPetal
                gradientId="lotusRearLeft"
                path="M140 157 C78 130 55 86 59 47 C106 62 137 105 140 157Z"
                transform={[
                  { rotate: leftPetalRotation },
                  { scale: leftPetalScale },
                ]}
              />

              {/* Rear right petal */}
              <LotusPetal
                gradientId="lotusRearRight"
                path="M140 157 C202 130 225 86 221 47 C174 62 143 105 140 157Z"
                transform={[
                  { rotate: rightPetalRotation },
                  { scale: rightPetalScale },
                ]}
              />

              {/* Middle left petal */}
              <LotusPetal
                gradientId="lotusMiddleLeft"
                path="M133 172 C72 163 32 135 23 105 C75 103 117 132 133 172Z"
                fillStart="#FFD9F5"
                fillMiddle="#C47BFF"
                fillEnd="#8052E8"
                transform={[
                  { rotate: middleLeftRotation },
                  { scale: leftPetalScale },
                ]}
              />

              {/* Middle right petal */}
              <LotusPetal
                gradientId="lotusMiddleRight"
                path="M147 172 C208 163 248 135 257 105 C205 103 163 132 147 172Z"
                fillStart="#FFD9F5"
                fillMiddle="#C47BFF"
                fillEnd="#8052E8"
                transform={[
                  { rotate: middleRightRotation },
                  { scale: rightPetalScale },
                ]}
              />

              {/* Front left petal */}
              <LotusPetal
                gradientId="lotusFrontLeft"
                path="M140 190 C91 198 51 186 22 166 C67 148 112 160 140 190Z"
                transform={[
                  { rotate: leftPetalRotation },
                  { scale: frontPetalScale },
                ]}
              />

              {/* Front right petal */}
              <LotusPetal
                gradientId="lotusFrontRight"
                path="M140 190 C189 198 229 186 258 166 C213 148 168 160 140 190Z"
                transform={[
                  { rotate: rightPetalRotation },
                  { scale: frontPetalScale },
                ]}
              />

              {/* Bottom central petal */}
              <LotusPetal
                gradientId="lotusBottom"
                path="M140 194 C111 215 115 244 140 266 C165 244 169 215 140 194Z"
                fillStart="#FFD9F5"
                fillMiddle="#C47BFF"
                fillEnd="#8052E8"
                transform={[{ scaleY: bottomPetalScale }]}
              />

              {/* Petal veins and floating particles */}
              <Svg
                width={280}
                height={280}
                viewBox="0 0 280 280"
                style={{ position: "absolute" }}
              >
                <Path
                  d="M140 153 Q140 90 140 20"
                  stroke="#FFF0FF"
                  strokeWidth="1.2"
                  opacity="0.55"
                  fill="none"
                />

                <Path
                  d="M135 171 Q93 119 62 51"
                  stroke="#FFF0FF"
                  strokeWidth="1"
                  opacity="0.45"
                  fill="none"
                />

                <Path
                  d="M145 171 Q187 119 218 51"
                  stroke="#FFF0FF"
                  strokeWidth="1"
                  opacity="0.45"
                  fill="none"
                />

                <Path
                  d="M140 190 Q80 169 25 107"
                  stroke="#FFF0FF"
                  strokeWidth="1"
                  opacity="0.4"
                  fill="none"
                />

                <Path
                  d="M140 190 Q200 169 255 107"
                  stroke="#FFF0FF"
                  strokeWidth="1"
                  opacity="0.4"
                  fill="none"
                />

                {[
                  [35, 55, 2.5],
                  [52, 91, 1.8],
                  [235, 48, 2.5],
                  [224, 91, 1.8],
                  [27, 143, 2],
                  [253, 135, 2.2],
                  [55, 218, 2.5],
                  [224, 225, 2],
                  [88, 35, 1.5],
                  [194, 29, 1.5],
                ].map(([x, y, r], index) => (
                  <AnimatedCircle
                    key={index}
                    cx={x}
                    cy={particleMotion.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange:
                        index % 2 === 0
                          ? [
                            y + (1.5 + (index % 3)),
                            y - (1.5 + (index % 3)),
                            y + (1.5 + (index % 3)),
                          ]
                          : [
                            y - (1.5 + (index % 3)),
                            y + (1.5 + (index % 3)),
                            y - (1.5 + (index % 3)),
                          ],
                    })}
                    r={r}
                    fill="#FFD9FF"
                    opacity={particleOpacity}
                  />
                ))}
              </Svg>

              {/* Stationary golden centre */}
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: 106,
                  height: 106,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {/* Warm golden outer halo */}
                <Animated.View
                  style={{
                    position: "absolute",
                    width: 122,
                    height: 122,
                    borderRadius: 61,
                    backgroundColor: "#FFCA91",
                    opacity: glow.interpolate({
                      inputRange: [0.25, 0.9],
                      outputRange: [0.12, 0.3],
                    }),
                    shadowColor: "#FFC078",
                    shadowOpacity: 0.85,
                    shadowRadius: 28,
                    elevation: 20,
                  }}
                />

                {/* Inner rose-gold glow */}
                <View
                  style={{
                    position: "absolute",
                    width: 106,
                    height: 106,
                    borderRadius: 55,
                    backgroundColor: "#FFC3DB",
                    opacity: 0.2,
                    shadowColor: "#FFD3E7",
                    shadowOpacity: 1,
                    shadowRadius: 18,
                    elevation: 12,
                  }}
                />

                <Svg width={106} height={106} viewBox="0 0 106 106">
                  <Defs>
                    <SvgGradient
                      id="lotusGoldenCentre"
                      x1="0"
                      y1="0"
                      x2="0.5"
                      y2="1"
                    >
                      <Stop offset="0" stopColor="#FFF9E8" />
                      <Stop offset="0.25" stopColor="#FFE0B8" />
                      <Stop offset="0.55" stopColor="#FFC0C9" />
                      <Stop offset="1" stopColor="#E98ACB" />
                    </SvgGradient>
                  </Defs>

                  <Circle
                    cx="53"
                    cy="53"
                    r="46"
                    fill="url(#lotusGoldenCentre)"
                    stroke="#FFE9EF"
                    strokeWidth="2"
                  />

                  {/* Soft golden highlight */}
                  <Circle
                    cx="38"
                    cy="34"
                    r="10"
                    fill="#FFFFFF"
                    opacity="0.18"
                  />

                  <Circle
                    cx="53"
                    cy="53"
                    r="38"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                    opacity="0.5"
                  />

                  {/* Breathing lungs symbol */}
                  <Path
                    d="
            M53 32 L53 68
            M49 43
            C39 36 32 39 26 49
            C20 58 18 72 24 75
            C32 79 42 69 49 59
            M57 43
            C67 36 74 39 80 49
            C86 58 88 72 82 75
            C74 79 64 69 57 59
          "
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
            </View>
          )}

          {/* RIPPLE THEME */}

          {preferences.orbTheme === "ripple" && (
            <>
              {[0, 1, 2].map((index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.rippleRing,
                    {
                      borderColor: theme.secondary,
                      opacity: preferences.reducedMotion ? 0.35 : rippleOpacity,
                      transform: [
                        {
                          scale: preferences.reducedMotion
                            ? 0.85 + index * 0.3
                            : particleMotion.interpolate({
                              inputRange: [0, 0.5, 1],
                              outputRange: [
                                0.65 + index * 0.25,
                                1.15 + index * 0.25,
                                1.65 + index * 0.25,
                              ],
                            }),
                        },
                      ],
                    },
                  ]}
                />
              ))}

              <Animated.View
                style={[styles.waterOrb, { transform: [{ scale }] }]}
              >
                <LinearGradient
                  colors={["#D8FAFF", "#69C7E8", "#155578"]}
                  style={styles.waterGradient}
                >
                  <View style={styles.waterHighlight} />
                  <View style={styles.waterHighlightTwo} />
                </LinearGradient>
              </Animated.View>
            </>
          )}

          {/* SOLAR THEME */}

          {preferences.orbTheme === "solar" && (
            <>
              <Animated.View
                style={[
                  styles.solarRays,
                  {
                    transform: [
                      {
                        rotate: preferences.reducedMotion
                          ? "0deg"
                          : themeRotation,
                      },
                      { scale },
                    ],
                  },
                ]}
              >
                {Array.from({ length: 12 }).map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.solarRay,
                      {
                        transform: [{ rotate: `${index * 30}deg` }],
                      },
                    ]}
                  />
                ))}
              </Animated.View>

              <Animated.View
                style={[styles.solarOrb, { transform: [{ scale }] }]}
              >
                <LinearGradient
                  colors={["#FFF8D7", "#FFC66F", "#D87935"]}
                  style={styles.solarGradient}
                >
                  <View style={styles.solarHighlight} />
                </LinearGradient>
              </Animated.View>
            </>
          )}
        </View>

        <Text style={styles.phase}>
          {!running ? "Take your time" : PHASE_LABELS[currentPhase]}
        </Text>

        <Text style={styles.hint}>
          {!running
            ? "Paused. Resume when you feel ready."
            : PHASE_HINTS[currentPhase]}
        </Text>

        <View style={styles.progressTrack}>
          <View
            style={[styles.progressFill, { width: `${progress * 100}%` }]}
          />
        </View>

        <View style={styles.timeRow}>
          <Text style={styles.time}>
            {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")} remaining
          </Text>

          <Text style={styles.time}>{sessionDurationLabel}</Text>
        </View>

        <Pressable style={styles.primary} onPress={togglePause}>
          <Text style={styles.primaryText}>
            {running ? "PAUSE SESSION" : "RESUME SESSION"}
          </Text>
        </Pressable>

        <Pressable style={styles.secondary} onPress={reset}>
          <Text style={styles.secondaryText}>Start again</Text>
        </Pressable>

        <Text style={styles.footnote}>
          Keep every breath and pause comfortable. Never force a breath hold.
          Return to natural breathing or stop if you feel uncomfortable or
          dizzy.
        </Text>
      </View>
    </LinearGradient>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 55,
    paddingBottom: 20,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  back: {
    color: "#C4D8F4",
    fontSize: 14,
    fontWeight: "800",
  },

  themeLabel: {
    color: "#AFC8EC",
    fontSize: 9,
    letterSpacing: 2,
    fontWeight: "800",
  },

  settings: {
    color: "#C4D8F4",
    fontSize: 22,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  eyebrow: {
    color: "#AFC8EC",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 2,
  },

  title: {
    color: "#F6F8FF",
    fontSize: 28,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 12,
  },

  subtitle: {
    color: "#B9C9E0",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 9,
    maxWidth: 300,
  },

  orbStage: {
    height: 300,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 5,
  },

  outerGlow: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 150,
  },

  // ENERGY

  energyHalo: {
    position: "absolute",
    width: 255,
    height: 255,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: "#73BFFF",
    backgroundColor: "rgba(49,125,194,0.07)",
  },

  energyOrbit: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "flex-start",
    borderWidth: 1.5,
    borderRadius: 150,
  },

  energyOrbitOuter: {
    width: 255,
    height: 175,
  },

  energyOrbitInner: {
    width: 225,
    height: 205,
    borderWidth: 1,
  },

  energyOrbitNode: {
    width: 9,
    height: 9,
    borderRadius: 6,
    backgroundColor: "#C8EBFF",
    marginTop: -5,
    shadowColor: "#8DCFFF",
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },

  energyOrbitNodeSmall: {
    width: 6,
    height: 6,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
    marginTop: -3,
    shadowColor: "#B5E5FF",
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 8,
  },

  energyParticle: {
    position: "absolute",
    borderRadius: 20,
    marginLeft: -3,
    marginTop: -3,
    elevation: 8,
    shadowColor: "#A5D9FF",
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },

  energyOrbAssembly: {
    width: 190,
    height: 190,
    alignItems: "center",
    justifyContent: "center",
  },

  energyShell: {
    width: 190,
    height: 190,
    borderRadius: 100,
    padding: 9,
    borderWidth: 1.5,
    borderColor: "rgba(191,226,255,0.85)",
    backgroundColor: "rgba(103,167,224,0.16)",
    shadowColor: "#78BDFF",
    shadowOpacity: 0.85,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
    elevation: 22,
  },

  energyShellGradient: {
    flex: 1,
    borderRadius: 100,
    padding: 7,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(219,242,255,0.55)",
  },

  energyInnerSphere: {
    flex: 1,
    width: "100%",
    borderRadius: 100,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(222,244,255,0.7)",
  },

  energyInnerGradient: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  energyCore: {
    width: 75,
    height: 75,
    borderRadius: 45,
    padding: 4,
    backgroundColor: "rgba(255,255,255,0.32)",
    shadowColor: "#FFFFFF",
    shadowOpacity: 1,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 0 },
    elevation: 18,
  },

  energyCoreGradient: {
    flex: 1,
    borderRadius: 45,
    backgroundColor: "#FFFFFF",
  },

  energyHighlight: {
    position: "absolute",
    width: 95,
    height: 42,
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.55)",
    top: 24,
    left: 30,
    transform: [{ rotate: "-38deg" }],
  },

  energyLowerShade: {
    position: "absolute",
    width: 160,
    height: 65,
    borderRadius: 100,
    backgroundColor: "rgba(5,35,75,0.22)",
    bottom: -32,
  },

  energyGlassReflection: {
    position: "absolute",
    width: 50,
    height: 115,
    borderRadius: 40,
    borderLeftWidth: 2,
    borderLeftColor: "rgba(255,255,255,0.55)",
    top: 15,
    left: 12,
    transform: [{ rotate: "18deg" }],
  },

  energyRim: {
    position: "absolute",
    width: 177,
    height: 177,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: "rgba(229,246,255,0.55)",
  },

  // AURORA

  auroraRibbon: {
    position: "absolute",
    width: 155,
    height: 245,
    borderWidth: 5,
    borderRadius: 130,
    opacity: 0.65,
  },

  auroraRibbonTwo: {
    width: 190,
    height: 225,
    borderWidth: 4,
    opacity: 0.55,
  },

  auroraRibbonThree: {
    width: 220,
    height: 175,
    borderWidth: 3,
    opacity: 0.4,
  },

  auroraCore: {
    width: 145,
    height: 145,
    borderRadius: 90,
    overflow: "hidden",
    elevation: 15,
  },

  auroraGradient: {
    flex: 1,
    borderRadius: 90,
    alignItems: "center",
    justifyContent: "center",
  },

  auroraHighlight: {
    width: 65,
    height: 65,
    borderRadius: 40,
    backgroundColor: "#FFFFFF",
    opacity: 0.35,
    transform: [{ translateY: -15 }],
  },

  // RIPPLE

  rippleRing: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 100,
    borderWidth: 2,
  },

  waterOrb: {
    width: 155,
    height: 155,
    borderRadius: 90,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#A5ECFF",
    elevation: 20,
  },

  waterGradient: {
    flex: 1,
    borderRadius: 90,
    alignItems: "center",
    justifyContent: "center",
  },

  waterHighlight: {
    position: "absolute",
    width: 95,
    height: 30,
    borderRadius: 50,
    backgroundColor: "#FFFFFF",
    opacity: 0.35,
    top: 28,
    left: 25,
    transform: [{ rotate: "-35deg" }],
  },

  waterHighlightTwo: {
    position: "absolute",
    width: 50,
    height: 15,
    borderRadius: 30,
    backgroundColor: "#FFFFFF",
    opacity: 0.2,
    bottom: 35,
    right: 25,
  },

  // SOLAR

  solarRays: {
    position: "absolute",
    width: 245,
    height: 245,
    alignItems: "center",
    justifyContent: "center",
  },

  solarRay: {
    position: "absolute",
    width: 9,
    height: 45,
    borderRadius: 10,
    backgroundColor: "#FFC978",
    top: 0,
    opacity: 0.85,
  },

  solarOrb: {
    width: 155,
    height: 155,
    borderRadius: 90,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#FFE6A5",
    elevation: 25,
    shadowColor: "#FFB34F",
    shadowOpacity: 0.9,
    shadowRadius: 35,
  },

  solarGradient: {
    flex: 1,
    borderRadius: 90,
    alignItems: "center",
    justifyContent: "center",
  },

  solarHighlight: {
    width: 75,
    height: 75,
    borderRadius: 50,
    backgroundColor: "#FFFFFF",
    opacity: 0.3,
    transform: [{ translateY: -18 }],
  },

  // SESSION UI

  phase: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 5,
  },

  hint: {
    color: "#C2D2E9",
    fontSize: 12,
    marginTop: 7,
  },

  progressTrack: {
    height: 5,
    width: "100%",
    backgroundColor: "#314764",
    borderRadius: 8,
    marginTop: 25,
    overflow: "hidden",
  },

  progressFill: {
    height: 5,
    backgroundColor: "#B7D3FF",
    borderRadius: 8,
  },

  timeRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 9,
  },

  time: {
    color: "#AFC1DA",
    fontSize: 11,
  },

  primary: {
    backgroundColor: "#B7D3FF",
    paddingVertical: 16,
    borderRadius: 15,
    width: "100%",
    alignItems: "center",
    marginTop: 25,
  },

  primaryText: {
    color: "#10213B",
    fontWeight: "900",
    letterSpacing: 1,
  },

  secondary: {
    padding: 12,
    marginTop: 4,
  },

  secondaryText: {
    color: "#C2D6F2",
    fontWeight: "600",
  },

  footnote: {
    color: "#92A8C8",
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 7,
  },

  completionStar: {
    color: "#C5DFFF",
    fontSize: 55,
    marginBottom: 20,
  },
});
