// FADER FM - presets d'usine.
#pragma once

#include "faderfm/Params.h"

#include <string>
#include <vector>

namespace faderfm
{

struct FactoryPreset
{
    std::string name;
    std::string description;
    ParamValues values;
};

const std::vector<FactoryPreset>& factoryPresets();
int findFactoryPreset(const std::string& name);   // -1 si introuvable

} // namespace faderfm
