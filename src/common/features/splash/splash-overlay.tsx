import { LinearGradient } from "expo-linear-gradient";
import { hideAsync } from "expo-splash-screen";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, {
	Easing,
	type SharedValue,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withDelay,
	withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { computeLogoLayout, type GlyphLayer, type GlyphLayout, type LogoLayout } from "@/common/features/splash/splash-layout";
import {
	edgeFeatherOpacity,
	glowOpacity,
	iconShift,
	INTRO_DURATION_MS,
	revealedDistance,
	revealFrame,
} from "@/common/features/splash/splash-variants";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { darkColors } from "@/common/lib/theme";
import { LOGO_ICON_PATHS, LOGO_PRIMARY_PATH, LOGO_WHITE_PATH, REEL_YELLOW } from "@/common/ui/brand-paths";

const SPLASH_LOGO_WIDTH = 220;
const SPLASH_LOGO_SCREEN_FRACTION = 0.6;

// A TV box is slow to boot and restarted often, so the same intro plays faster there and hands over sooner.
const NATIVE_HANDOFF_DELAY_MS = isTvBuild ? 0 : 140;
const EXIT_DURATION_MS = isTvBuild ? 200 : 340;
const INTRO_PLAY_MS = isTvBuild ? 750 : INTRO_DURATION_MS;
const EXIT_LIFT = 10;
const GLOW_ICON_RATIO = 3.2;
const FEATHER_WIDTH = 18;
const FEATHER_BLEED = 4;
const TRANSPARENT_BACKGROUND = `${darkColors.background}00`;

const styles = StyleSheet.create({
	overlay: {
		...StyleSheet.absoluteFill,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: darkColors.background,
		zIndex: 1000,
	},
	glyph: {
		position: "absolute",
		top: 0,
		bottom: 0,
		overflow: "hidden",
	},
	feather: {
		position: "absolute",
		top: -FEATHER_BLEED,
		bottom: -FEATHER_BLEED,
		width: FEATHER_WIDTH,
	},
	glow: {
		position: "absolute",
	},
	glyphInner: {
		position: "absolute",
		top: 0,
		left: 0,
	},
});

function LayerPaths({ layer }: { layer: GlyphLayer }): ReactNode {
	if (layer === "primary") return <Path d={LOGO_PRIMARY_PATH} fill={darkColors.accent} />;
	if (layer === "white") return <Path d={LOGO_WHITE_PATH} fill={darkColors.textPrimary} />;
	return LOGO_ICON_PATHS.map((path) => <Path key={path} d={path} fill={REEL_YELLOW} />);
}

interface GlyphProps {
	glyph: GlyphLayout;
	layout: LogoLayout;
	progress: SharedValue<number>;
}

function Glyph({ glyph, layout, progress }: GlyphProps): ReactNode {
	const outerStyle = useAnimatedStyle(() => {
		const frame = revealFrame(progress.value, glyph, layout);
		const visible = Math.max(0, 1 - frame.clipStart - frame.clipEnd);
		return {
			opacity: frame.opacity,
			left: glyph.left + frame.clipStart * glyph.width,
			width: glyph.width * visible,
			transform: [{ translateX: frame.x }, { scale: frame.scale }],
		};
	});
	const innerStyle = useAnimatedStyle(() => {
		const frame = revealFrame(progress.value, glyph, layout);
		return { transform: [{ translateX: -frame.clipStart * glyph.width }] };
	});
	return (
		<Animated.View style={[styles.glyph, outerStyle]}>
			<Animated.View style={[styles.glyphInner, { width: glyph.width, height: layout.height }, innerStyle]}>
				<Svg
					width={glyph.width}
					height={layout.height}
					viewBox={`${glyph.viewBoxStart} ${layout.viewBoxTop} ${glyph.viewBoxWidth} ${layout.viewBoxHeight}`}
				>
					{glyph.layers.map((layer) => (
						<LayerPaths key={layer} layer={layer} />
					))}
				</Svg>
			</Animated.View>
		</Animated.View>
	);
}

interface DecorationProps {
	layout: LogoLayout;
	progress: SharedValue<number>;
}

function IconGlow({ layout, progress }: DecorationProps): ReactNode {
	const size = layout.iconHalfWidth * 2 * GLOW_ICON_RATIO;
	const style = useAnimatedStyle(() => ({
		opacity: glowOpacity(progress.value),
		left: layout.iconCenter + iconShift(progress.value, layout) - size / 2,
	}));
	return (
		<Animated.View style={[styles.glow, { width: size, height: size, top: (layout.height - size) / 2 }, style]}>
			<Svg width={size} height={size}>
				<Defs>
					<RadialGradient id="splash-glow" cx="50%" cy="50%" r="50%">
						<Stop offset="0" stopColor={REEL_YELLOW} stopOpacity={0.55} />
						<Stop offset="0.35" stopColor={REEL_YELLOW} stopOpacity={0.18} />
						<Stop offset="0.7" stopColor={REEL_YELLOW} stopOpacity={0} />
					</RadialGradient>
				</Defs>
				<Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#splash-glow)" />
			</Svg>
		</Animated.View>
	);
}

function EdgeFeather({ layout, progress, side }: DecorationProps & { side: "left" | "right" }): ReactNode {
	const style = useAnimatedStyle(() => {
		const center = layout.iconCenter + iconShift(progress.value, layout);
		const revealed = revealedDistance(progress.value, layout);
		return {
			opacity: edgeFeatherOpacity(progress.value),
			left: side === "left" ? center - revealed - 1 : center + revealed + 1 - FEATHER_WIDTH,
		};
	});
	const colors = [darkColors.background, TRANSPARENT_BACKGROUND] as const;
	return (
		<Animated.View style={[styles.feather, style]} pointerEvents="none">
			<LinearGradient
				colors={colors}
				start={{ x: side === "left" ? 0 : 1, y: 0 }}
				end={{ x: side === "left" ? 1 : 0, y: 0 }}
				style={StyleSheet.absoluteFill}
			/>
		</Animated.View>
	);
}

interface SplashOverlayProps {
	ready: boolean;
	onFinished: () => void;
}

function SplashOverlay({ ready, onFinished }: SplashOverlayProps): ReactNode {
	const reducedMotion = useReducedMotion();
	const { width: screenWidth } = useWindowDimensions();
	const layout = useMemo(() => computeLogoLayout(Math.min(SPLASH_LOGO_WIDTH, screenWidth * SPLASH_LOGO_SCREEN_FRACTION)), [screenWidth]);
	const letterGlyphs = useMemo(() => layout.glyphs.filter((glyph) => glyph.side !== "icon"), [layout]);
	const iconGlyphs = useMemo(() => layout.glyphs.filter((glyph) => glyph.side === "icon"), [layout]);
	const progress = useSharedValue(0);
	const exit = useSharedValue(0);
	const [introDone, setIntroDone] = useState(false);

	const markIntroDone = useCallback(() => setIntroDone(true), []);

	const started = useRef(false);

	const handleLayout = useCallback(() => {
		if (started.current) return;
		started.current = true;
		detach(hideAsync());
		progress.set(
			withDelay(
				NATIVE_HANDOFF_DELAY_MS,
				withTiming(1, { duration: reducedMotion ? 0 : INTRO_PLAY_MS, easing: Easing.linear }, (finished) => {
					if (finished) scheduleOnRN(markIntroDone);
				}),
			),
		);
	}, [progress, reducedMotion, markIntroDone]);

	useEffect(() => {
		if (!(introDone && ready)) return;
		exit.set(
			withTiming(1, { duration: EXIT_DURATION_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
				if (finished) scheduleOnRN(onFinished);
			}),
		);
	}, [introDone, ready, exit, onFinished]);

	const exiting = introDone && ready;
	const overlayStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
	const logoStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -EXIT_LIFT * exit.value }] }));

	return (
		<Animated.View style={[styles.overlay, overlayStyle]} pointerEvents={exiting ? "none" : "auto"} onLayout={handleLayout}>
			<Animated.View style={[{ width: layout.width, height: layout.height }, logoStyle]}>
				<IconGlow layout={layout} progress={progress} />
				{letterGlyphs.map((glyph) => (
					<Glyph key={glyph.key} glyph={glyph} layout={layout} progress={progress} />
				))}
				<EdgeFeather layout={layout} progress={progress} side="left" />
				<EdgeFeather layout={layout} progress={progress} side="right" />
				{iconGlyphs.map((glyph) => (
					<Glyph key={glyph.key} glyph={glyph} layout={layout} progress={progress} />
				))}
			</Animated.View>
		</Animated.View>
	);
}

export function SplashHost({ ready }: { ready: boolean }): ReactNode {
	const [finished, setFinished] = useState(false);
	const finish = useCallback(() => setFinished(true), []);
	if (finished) return null;
	return <SplashOverlay ready={ready} onFinished={finish} />;
}
