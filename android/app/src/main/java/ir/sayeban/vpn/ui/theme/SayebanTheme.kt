package ir.sayeban.vpn.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val MidnightBg = Color(0xFF050810)
val MidnightSurface = Color(0xFF0C121F)
val MidnightSurface2 = Color(0xFF141D31)
val TealAccent = Color(0xFF2DD4BF)
val CyanAccent = Color(0xFF38BDF8)
val GreenOk = Color(0xFF22C55E)
val AmberWarn = Color(0xFFF59E0B)
val RedErr = Color(0xFFEF4444)

private val SayebanDarkColors = darkColorScheme(
    primary = TealAccent,
    onPrimary = Color(0xFF042F2E),
    secondary = CyanAccent,
    onSecondary = Color(0xFF082F49),
    background = MidnightBg,
    onBackground = Color(0xFFEEF4FF),
    surface = MidnightSurface,
    onSurface = Color(0xFFEEF4FF),
    surfaceVariant = MidnightSurface2,
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = Color(0xFF24344F),
    error = RedErr
)

private val SayebanLightColors = lightColorScheme(
    primary = Color(0xFF0F766E),
    onPrimary = Color.White,
    secondary = Color(0xFF0284C7),
    onSecondary = Color.White,
    background = Color(0xFFF4F7FB),
    onBackground = Color(0xFF0F172A),
    surface = Color.White,
    onSurface = Color(0xFF0F172A),
    surfaceVariant = Color(0xFFE8EFF7),
    onSurfaceVariant = Color(0xFF475569),
    outline = Color(0xFFCBD5E1),
    error = Color(0xFFDC2626)
)

@Composable
fun SayebanTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) SayebanDarkColors else SayebanLightColors,
        content = content
    )
}
