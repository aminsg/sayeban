package ir.sayeban.vpn.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// Backward-compatible semantic colors used across existing screens
val MidnightBg = Color(0xFF050810)
val MidnightSurface = Color(0xFF0C121F)
val MidnightSurface2 = Color(0xFF141D31)
val TealAccent = Color(0xFF2DD4BF)
val CyanAccent = Color(0xFF38BDF8)
val GreenOk = Color(0xFF22C55E)
val AmberWarn = Color(0xFFF59E0B)
val RedErr = Color(0xFFEF4444)

data class SayebanThemePreset(
    val id: String,
    val labelFa: String,
    val labelEn: String,
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val accent: Color,
    val secondary: Color,
    val isLight: Boolean,
    val defaultCardStyle: String,
    val defaultCornerStyle: String,
    val defaultDensity: String
)

data class SayebanVisualStyle(
    val presetId: String = "midnight-teal",
    val isLight: Boolean = false,
    val cardStyle: String = "glass",
    val cornerRadius: Dp = 16.dp,
    val cardPadding: Dp = 14.dp,
    val sectionGap: Dp = 12.dp,
    val borderWidth: Dp = 1.dp,
    val borderAlpha: Float = 0.35f,
    val surfaceAlpha: Float = 0.94f,
    val bgColor: Color = MidnightBg,
    val surfaceColor: Color = MidnightSurface,
    val surface2Color: Color = MidnightSurface2,
    val accentColor: Color = TealAccent
)

val LocalSayebanStyle = staticCompositionLocalOf { SayebanVisualStyle() }

val SAYEBAN_THEME_PRESETS: List<SayebanThemePreset> = listOf(
    SayebanThemePreset("midnight-teal", "نیمه‌شب فیروزه‌ای", "Midnight Teal", Color(0xFF050810), Color(0xFF0C121F), Color(0xFF141D31), Color(0xFF2DD4BF), Color(0xFF38BDF8), false, "glass", "balanced", "normal"),
    SayebanThemePreset("obsidian-violet", "ابسیدین بنفش", "Obsidian Violet", Color(0xFF070511), Color(0xFF120E24), Color(0xFF1B1433), Color(0xFFA78BFA), Color(0xFFEC4899), false, "glass", "balanced", "normal"),
    SayebanThemePreset("emerald-cyber", "سایبر زمردی", "Emerald Cyber", Color(0xFF030B08), Color(0xFF061811), Color(0xFF0B241A), Color(0xFF10B981), Color(0xFF34D399), false, "bordered", "sharp", "compact"),
    SayebanThemePreset("amber-carbon", "کربن کهربایی", "Amber Carbon", Color(0xFF0D0A07), Color(0xFF17120D), Color(0xFF221A12), Color(0xFFF59E0B), Color(0xFFFB923C), false, "solid", "sharp", "normal"),
    SayebanThemePreset("daylight-crisp", "روز شفاف", "Daylight Crisp", Color(0xFFF1F5F9), Color(0xFFFFFFFF), Color(0xFFE2E8F0), Color(0xFF0D9488), Color(0xFF0284C7), true, "solid", "balanced", "normal"),
    SayebanThemePreset("aero-glass", "آئرو گلس", "Aero Glass", Color(0xFF071324), Color(0xFF0F1E36), Color(0xFF193052), Color(0xFF38BDF8), Color(0xFF7DD3FC), false, "glass", "soft", "spacious"),
    SayebanThemePreset("paper-editorial", "کاغذ چاپی", "Paper Editorial", Color(0xFFF5F1E8), Color(0xFFFCFAF5), Color(0xFFEEE8DA), Color(0xFFB45309), Color(0xFF78350F), true, "flat", "sharp", "spacious"),
    SayebanThemePreset("bento-brutal", "بنتو بروتال", "Bento Brutal", Color(0xFFFFFDF5), Color(0xFFFFFFFF), Color(0xFFFDE047), Color(0xFF2563EB), Color(0xFFF97316), true, "bordered", "sharp", "normal"),
    SayebanThemePreset("hud-command", "فرماندهی HUD", "HUD Command", Color(0xFF04090F), Color(0xFF06111E), Color(0xFF081829), Color(0xFF22D3EE), Color(0xFF38BDF8), false, "bordered", "sharp", "compact"),
    SayebanThemePreset("nordic-soft", "نوردیک آرام", "Nordic Soft", Color(0xFF1E2430), Color(0xFF252D3B), Color(0xFF2E3646), Color(0xFF88C0D0), Color(0xFF81A1C1), false, "solid", "soft", "spacious"),
    SayebanThemePreset("synthwave-grid", "سینث‌ویو نئون", "Synthwave Grid", Color(0xFF120624), Color(0xFF1E0B38), Color(0xFF2D1152), Color(0xFFFF2A9D), Color(0xFF00F0FF), false, "glass", "balanced", "normal"),
    SayebanThemePreset("matrix-mono", "ماتریکس ترمینال", "Matrix Mono", Color(0xFF020804), Color(0xFF051209), Color(0xFF0A1C0F), Color(0xFF00FF66), Color(0xFF22C55E), false, "bordered", "sharp", "compact"),
    SayebanThemePreset("swiss-bauhaus", "سوئیس باوهاوس", "Swiss Bauhaus", Color(0xFFF4F1E8), Color(0xFFFFFDF7), Color(0xFFE5DFD2), Color(0xFFDC2626), Color(0xFF111111), true, "bordered", "sharp", "normal"),
    SayebanThemePreset("royal-obsidian", "سلطنتی طلایی", "Royal Obsidian", Color(0xFF080706), Color(0xFF120F0C), Color(0xFF1C1813), Color(0xFFD4AF37), Color(0xFFEAB308), false, "solid", "balanced", "spacious"),
    SayebanThemePreset("oceanic-depth", "اعماق اقیانوس", "Oceanic Depth", Color(0xFF03131D), Color(0xFF06202F), Color(0xFF0B2E42), Color(0xFF22D3EE), Color(0xFF0EA5E9), false, "glass", "soft", "spacious"),
    SayebanThemePreset("solarized-warm", "سولارایزد گرم", "Solarized Warm", Color(0xFFFDF6E3), Color(0xFFEEE8D5), Color(0xFFE7E0C9), Color(0xFFB58900), Color(0xFF268BD2), true, "flat", "balanced", "normal"),
    SayebanThemePreset("sakura-mist", "ساکورا پاستلی", "Sakura Mist", Color(0xFFFFF5F8), Color(0xFFFFFFFF), Color(0xFFFCE7F3), Color(0xFFDB2777), Color(0xFFF472B6), true, "glass", "soft", "spacious"),
    SayebanThemePreset("blueprint-cad", "بلوپرینت معماری", "Blueprint CAD", Color(0xFF0C3B73), Color(0xFF0B3261), Color(0xFF0E417E), Color(0xFFFDE047), Color(0xFF93C5FD), false, "bordered", "sharp", "compact"),
    SayebanThemePreset("clay-neumorph", "کِلی نیومورف", "Clay Neumorph", Color(0xFFE2E8F0), Color(0xFFEBF0F6), Color(0xFFDCE4EE), Color(0xFF4F46E5), Color(0xFF7C3AED), true, "solid", "soft", "spacious"),
    SayebanThemePreset("stealth-oled", "مخفی OLED", "Stealth OLED", Color(0xFF000000), Color(0xFF09090B), Color(0xFF141417), Color(0xFFE5E5E5), Color(0xFFA1A1AA), false, "flat", "balanced", "compact"),
    SayebanThemePreset("crimson-ops", "عملیات زرشکی", "Crimson Ops", Color(0xFF100407), Color(0xFF1A080D), Color(0xFF220B10), Color(0xFFF43F5E), Color(0xFFFB7185), false, "bordered", "sharp", "compact"),
    SayebanThemePreset("aurora-jade", "شفق یشمی", "Aurora Jade", Color(0xFF03110D), Color(0xFF072019), Color(0xFF0B2921), Color(0xFF34D399), Color(0xFF2DD4BF), false, "glass", "soft", "spacious"),
    SayebanThemePreset("desert-mirage", "سراب کویر", "Desert Mirage", Color(0xFF120905), Color(0xFF1E1009), Color(0xFF2C170D), Color(0xFFF97316), Color(0xFFFBBF24), false, "solid", "balanced", "normal"),
    SayebanThemePreset("arctic-frost", "یخچال قطبی", "Arctic Frost", Color(0xFFEEF6FF), Color(0xFFFFFFFF), Color(0xFFE0F2FE), Color(0xFF0284C7), Color(0xFF0EA5E9), true, "glass", "soft", "normal"),
    SayebanThemePreset("vapor-sunset", "غروب ویپور", "Vapor Sunset", Color(0xFF13081F), Color(0xFF1F0E31), Color(0xFF2B1342), Color(0xFFFB7185), Color(0xFFC084FC), false, "glass", "balanced", "normal"),
    SayebanThemePreset("graphite-pro", "گرافیت پرو", "Graphite Pro", Color(0xFF111317), Color(0xFF1A1D24), Color(0xFF222630), Color(0xFF60A5FA), Color(0xFF38BDF8), false, "solid", "balanced", "normal"),
    SayebanThemePreset("forest-sage", "جنگل مریم‌گلی", "Forest Sage", Color(0xFFF2F7F3), Color(0xFFFBFDFB), Color(0xFFE1EDE3), Color(0xFF15803D), Color(0xFF0D9488), true, "flat", "soft", "spacious"),
    SayebanThemePreset("cobalt-neon", "کبالت نئون", "Cobalt Neon", Color(0xFF03091A), Color(0xFF071638), Color(0xFF0D204F), Color(0xFF38BDF8), Color(0xFF22D3EE), false, "bordered", "sharp", "compact")
)

val ACCENT_SWATCHES = listOf(
    "#2DD4BF", "#38BDF8", "#818CF8", "#A78BFA", "#EC4899",
    "#F43F5E", "#F59E0B", "#22C55E", "#10B981", "#D4AF37"
)

fun findThemePreset(themeId: String, darkFallback: Boolean = true): SayebanThemePreset {
    return SAYEBAN_THEME_PRESETS.firstOrNull { it.id == themeId }
        ?: if (darkFallback) SAYEBAN_THEME_PRESETS.first()
        else SAYEBAN_THEME_PRESETS.first { it.id == "daylight-crisp" }
}

fun parseHexColor(hex: String): Color? {
    val clean = hex.trim().removePrefix("#")
    if (clean.length != 6) return null
    val rgb = clean.toLongOrNull(16) ?: return null
    return Color((0xFF000000L or rgb))
}

private fun contrastOn(color: Color): Color =
    if (color.luminance() > 0.45f) Color(0xFF0B1120) else Color(0xFFF8FAFC)

@Composable
fun SayebanTheme(
    darkTheme: Boolean = true,
    themeId: String = if (darkTheme) "midnight-teal" else "daylight-crisp",
    customAccentHex: String = "",
    cardStyle: String = "",
    cornerStyle: String = "",
    density: String = "",
    content: @Composable () -> Unit
) {
    val preset = findThemePreset(themeId, darkTheme)
    val effectiveAccent = parseHexColor(customAccentHex) ?: preset.accent
    val effCardStyle = cardStyle.ifBlank { preset.defaultCardStyle }
    val effCorner = cornerStyle.ifBlank { preset.defaultCornerStyle }
    val effDensity = density.ifBlank { preset.defaultDensity }

    val radius = when (effCorner) {
        "sharp" -> 6.dp
        "soft" -> 22.dp
        else -> 15.dp
    }
    val padding = when (effDensity) {
        "compact" -> 10.dp
        "spacious" -> 18.dp
        else -> 14.dp
    }
    val gap = when (effDensity) {
        "compact" -> 8.dp
        "spacious" -> 16.dp
        else -> 12.dp
    }
    val borderW = when (effCardStyle) {
        "bordered" -> 1.5.dp
        "flat" -> 0.dp
        else -> 1.dp
    }
    val borderA = when (effCardStyle) {
        "bordered" -> 0.72f
        "glass" -> 0.42f
        "solid" -> 0.25f
        else -> 0f
    }
    val surfA = when (effCardStyle) {
        "glass" -> 0.88f
        else -> 1f
    }

    val outlineColor = if (preset.isLight) Color(0xFFCBD5E1) else preset.surface2.copy(alpha = 0.95f)
    val onText = if (preset.isLight) Color(0xFF0F172A) else Color(0xFFEEF4FF)
    val onMuted = if (preset.isLight) Color(0xFF475569) else Color(0xFF94A3B8)

    val colorScheme = if (preset.isLight) {
        lightColorScheme(
            primary = effectiveAccent,
            onPrimary = contrastOn(effectiveAccent),
            secondary = preset.secondary,
            onSecondary = contrastOn(preset.secondary),
            background = preset.bg,
            onBackground = onText,
            surface = preset.surface,
            onSurface = onText,
            surfaceVariant = preset.surface2,
            onSurfaceVariant = onMuted,
            outline = outlineColor,
            error = Color(0xFFDC2626)
        )
    } else {
        darkColorScheme(
            primary = effectiveAccent,
            onPrimary = contrastOn(effectiveAccent),
            secondary = preset.secondary,
            onSecondary = contrastOn(preset.secondary),
            background = preset.bg,
            onBackground = onText,
            surface = preset.surface,
            onSurface = onText,
            surfaceVariant = preset.surface2,
            onSurfaceVariant = onMuted,
            outline = outlineColor,
            error = RedErr
        )
    }

    val visualStyle = SayebanVisualStyle(
        presetId = preset.id,
        isLight = preset.isLight,
        cardStyle = effCardStyle,
        cornerRadius = radius,
        cardPadding = padding,
        sectionGap = gap,
        borderWidth = borderW,
        borderAlpha = borderA,
        surfaceAlpha = surfA,
        bgColor = preset.bg,
        surfaceColor = preset.surface,
        surface2Color = preset.surface2,
        accentColor = effectiveAccent
    )

    CompositionLocalProvider(LocalSayebanStyle provides visualStyle) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content
        )
    }
}
