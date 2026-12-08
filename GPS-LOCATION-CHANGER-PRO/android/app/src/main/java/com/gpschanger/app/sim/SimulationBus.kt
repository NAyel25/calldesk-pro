package com.gpschanger.app.sim

import com.gpschanger.core.SimulationSample
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** État de la simulation, partagé entre le service et l'interface. */
data class SimStatus(
    val running: Boolean = false,
    val sample: SimulationSample? = null,
    val accuracyMeters: Float = 5f,
    val fusedActive: Boolean = false,
    val error: String? = null,
)

object SimulationBus {
    private val _status = MutableStateFlow(SimStatus())
    val status: StateFlow<SimStatus> = _status.asStateFlow()

    fun running(sample: SimulationSample, accuracy: Float, fused: Boolean) {
        _status.value = SimStatus(true, sample, accuracy, fused, null)
    }

    fun idle() {
        _status.value = _status.value.copy(running = false, fusedActive = false)
    }

    fun fail(message: String) {
        _status.value = SimStatus(running = false, error = message)
    }

    fun clearError() {
        _status.value = _status.value.copy(error = null)
    }
}
