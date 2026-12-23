# Preserve libbox gomobile bindings (loaded directly or via reflection)
-keep class io.nekohasekai.libbox.** { *; }
-keep interface io.nekohasekai.libbox.** { *; }
-dontwarn io.nekohasekai.libbox.**

# Preserve Go runtime glue
-keep class go.** { *; }
-dontwarn go.**

# Preserve Sayeban models and VPN service classes
-keep class ir.sayeban.vpn.model.** { *; }
-keep class ir.sayeban.vpn.vpn.** { *; }
