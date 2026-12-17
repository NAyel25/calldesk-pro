// FADER FM - point d'entree du plugin VST3.
#include "FaderProcessor.h"

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new FaderProcessor();
}
