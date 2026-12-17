# Moteur DSP FADER FM : bibliotheque C++17 sans dependance (utilisee par l'application,
# le plugin VST3, l'outil en ligne de commande et les tests).
add_library(faderfm_core STATIC
    src/AutoProcessor.cpp
    src/Dynamics.cpp
    src/FaderEngine.cpp
    src/Meters.cpp
    src/Oversampling.cpp
    src/Presets.cpp)

target_include_directories(faderfm_core PUBLIC include)
target_compile_features(faderfm_core PUBLIC cxx_std_17)
set_target_properties(faderfm_core PROPERTIES POSITION_INDEPENDENT_CODE ON)

if(MSVC)
    target_compile_options(faderfm_core PRIVATE /W4 /fp:fast)
else()
    target_compile_options(faderfm_core PRIVATE -Wall -Wextra -O3 -ffast-math -fno-finite-math-only)
endif()
