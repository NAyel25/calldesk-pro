package com.gpschanger.app.data

import android.content.Context
import com.gpschanger.core.Favorite
import com.gpschanger.core.FavoritesCodec
import com.gpschanger.core.GeoPoint
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID

/** Favoris enregistrés localement sur le téléphone (SharedPreferences privées). */
class FavoritesStore(context: Context) {
    private val prefs = context.getSharedPreferences("favorites", Context.MODE_PRIVATE)
    private val _favorites = MutableStateFlow(FavoritesCodec.decode(prefs.getString(KEY, "") ?: ""))
    val favorites: StateFlow<List<Favorite>> = _favorites.asStateFlow()

    fun add(name: String, point: GeoPoint) {
        val label = name.trim().ifEmpty { point.format(4) }
        save(_favorites.value + Favorite(UUID.randomUUID().toString(), label, point))
    }

    fun remove(id: String) = save(_favorites.value.filterNot { it.id == id })

    private fun save(list: List<Favorite>) {
        _favorites.value = list
        prefs.edit().putString(KEY, FavoritesCodec.encode(list)).apply()
    }

    private companion object { const val KEY = "list" }
}
