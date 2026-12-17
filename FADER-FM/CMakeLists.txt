# =====================================================================================
#  FADER FM - processeur audio professionnel de rendu radio FM
#  Cibles :
#    FaderFM            application autonome (lecteur, A/B, AUTO PROCESSING, export)
#    FaderFMPlugin_VST3 plugin VST3 (meme moteur, meme interface de reglage)
#    faderfm-cli        outil en ligne de commande (traitement par lots, mesures)
#    faderfm_tests      tests mesurables du moteur DSP (sans JUCE)
# =====================================================================================
cmake_minimum_required(VERSION 3.22)
project(FADER_FM VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
    set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)
endif()
if(MSVC)
    # runtime statique : l'executable fonctionne sans installer Visual C++ Redistributable
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

option(FADERFM_BUILD_JUCE  "Construire l'application, le plugin et l'outil CLI (JUCE)" ON)
option(FADERFM_BUILD_TESTS "Construire les tests du moteur DSP" ON)
set(FADERFM_JUCE_DIR "" CACHE PATH "Dossier JUCE local (sinon telechargement automatique)")

add_subdirectory(core)

if(FADERFM_BUILD_TESTS)
    enable_testing()
    add_executable(faderfm_tests tests/CoreTests.cpp)
    target_link_libraries(faderfm_tests PRIVATE faderfm_core)
    add_test(NAME faderfm_core_tests COMMAND faderfm_tests --quick WORKING_DIRECTORY ${CMAKE_BINARY_DIR})
endif()

if(NOT FADERFM_BUILD_JUCE)
    return()
endif()

# --- JUCE ----------------------------------------------------------------------------
if(FADERFM_JUCE_DIR)
    add_subdirectory(${FADERFM_JUCE_DIR} JUCE EXCLUDE_FROM_ALL)
else()
    include(FetchContent)
    FetchContent_Declare(JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG 8.0.9
        GIT_SHALLOW ON)
    FetchContent_MakeAvailable(JUCE)
endif()

set(FADERFM_SHARED_SOURCES
    shared/FaderProcessor.cpp
    shared/FaderEditor.cpp
    shared/FaderLookAndFeel.cpp
    shared/Panels.cpp
    shared/Widgets.cpp)

set(FADERFM_DEFINITIONS
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_USE_MP3AUDIOFORMAT=1
    JUCE_USE_LAME_AUDIO_FORMAT=1
    JUCE_USE_FLAC=1
    JUCE_DISPLAY_SPLASH_SCREEN=0
    JUCE_REPORT_APP_USAGE=0
    JUCE_MODAL_LOOPS_PERMITTED=0)

# --- Application autonome --------------------------------------------------------------
juce_add_gui_app(FaderFM
    PRODUCT_NAME "FADER FM"
    COMPANY_NAME "FADER FM"
    VERSION ${PROJECT_VERSION}
    ICON_BIG ${CMAKE_CURRENT_SOURCE_DIR}/resources/icon.png)
juce_generate_juce_header(FaderFM)
target_sources(FaderFM PRIVATE app/Main.cpp app/MainComponent.cpp shared/OfflineRenderer.cpp ${FADERFM_SHARED_SOURCES})
target_include_directories(FaderFM PRIVATE shared app)
target_compile_definitions(FaderFM PRIVATE ${FADERFM_DEFINITIONS})
target_link_libraries(FaderFM PRIVATE
    faderfm_core
    juce::juce_audio_utils juce::juce_audio_formats juce::juce_audio_devices juce::juce_dsp
    juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

# --- Plugin VST3 -------------------------------------------------------------------------
juce_add_plugin(FaderFMPlugin
    PRODUCT_NAME "FADER FM"
    COMPANY_NAME "FADER FM"
    VERSION ${PROJECT_VERSION}
    ICON_BIG ${CMAKE_CURRENT_SOURCE_DIR}/resources/icon.png
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS FALSE
    COPY_PLUGIN_AFTER_BUILD FALSE
    PLUGIN_MANUFACTURER_CODE Fdfm
    PLUGIN_CODE Ffm1
    VST3_CATEGORIES Fx Dynamics Mastering
    FORMATS VST3)
juce_generate_juce_header(FaderFMPlugin)
target_sources(FaderFMPlugin PRIVATE plugin/PluginEntry.cpp ${FADERFM_SHARED_SOURCES})
target_include_directories(FaderFMPlugin PRIVATE shared)
target_compile_definitions(FaderFMPlugin PUBLIC ${FADERFM_DEFINITIONS} JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(FaderFMPlugin PRIVATE
    faderfm_core
    juce::juce_audio_utils juce::juce_dsp
    juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

# --- Outil en ligne de commande -------------------------------------------------------------
juce_add_console_app(faderfm-cli PRODUCT_NAME "faderfm-cli")
juce_generate_juce_header(faderfm-cli)
target_sources(faderfm-cli PRIVATE cli/FaderCli.cpp shared/OfflineRenderer.cpp)
target_include_directories(faderfm-cli PRIVATE shared)
target_compile_definitions(faderfm-cli PRIVATE ${FADERFM_DEFINITIONS})
target_link_libraries(faderfm-cli PRIVATE
    faderfm_core
    juce::juce_audio_formats juce::juce_gui_basics
    juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)
