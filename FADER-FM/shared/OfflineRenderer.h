// FADER FM - traitement hors ligne (export) : lecture MP3/WAV/FLAC, traitement par le moteur,
// compensation de latence, dither TPDF en 16 bits, ecriture WAV 16/24 bits ou MP3 320 kb/s (LAME).
#pragma once

#include <JuceHeader.h>

#include "faderfm/AutoProcessor.h"
#include "faderfm/Meters.h"
#include "faderfm/Params.h"

namespace ffm
{

enum class ExportFormat { Wav16, Wav24, Mp3_320 };

struct RenderResult
{
    bool ok = false;
    juce::String error;
    faderfm::MeterReadings out;     // mesures du fichier produit
    double seconds = 0;
};

void registerFormats(juce::AudioFormatManager& fm);

// Recherche de l'encodeur LAME (a cote de l'executable, puis dans le PATH).
juce::File findLameExecutable();

// progress : 0..1, renvoyer false pour annuler
RenderResult renderFile(const juce::File& input, const juce::File& output, ExportFormat format,
                        const faderfm::ParamValues& values,
                        const std::function<bool(double)>& progress = {});

// Charge tout le fichier en memoire (pour l'analyse AUTO).
bool loadWholeFile(const juce::File& input, juce::AudioBuffer<float>& dest, double& sampleRate, juce::String& error,
                   double maxSeconds = 1800.0);

} // namespace ffm
