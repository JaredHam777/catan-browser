# Island assets

The [Poly Haven textures](https://polyhaven.com/license) and tevy models below are CC0. The game serves the converted files locally.

Terrain material indices pair each diffuse texture with its OpenGL normal map, marked N.

0. [Red sand](https://polyhaven.com/a/red_sand)
1. [Forest floor](https://polyhaven.com/a/forest_floor)
2. [Rock face 03](https://polyhaven.com/a/rock_face_03)
3. [Withered grass](https://polyhaven.com/a/withered_grass)
4. [Grass ground](https://polyhaven.com/a/grass_ground)
5. [Sand 01](https://polyhaven.com/a/sand_01)

Models use [sheep](https://tevy.dev/models/sheep) and [small limestone rock](https://tevy.dev/models/limestone-rock-small) at LOD1, plus [Norway spruce](https://tevy.dev/models/norway-spruce), [meadow grass](https://tevy.dev/models/meadow-grass-patch) and [wheat](https://tevy.dev/models/wheat-patch) at LOD2. The spruce foliage and trunk share instance transforms. The sheep mesh uses the resting pose.

Each binary starts with the vertex count listed in models.json worth of interleaved float32 positions, normals, UVs and linear RGB colors (11 floats per vertex). The remainder contains uint16 triangle indices. All values are little-endian. Textures are WebP.

The wave normal map is a locally generated periodic directional wave spectrum.

Close views use the hd- assets listed in detail.json. Sheep and limestone use LOD0. Spruce, meadow grass and wheat use LOD1 with higher-resolution texture maps. Each tile switches detail according to zoom and distance from the orbit center, with separate thresholds for entering and leaving close view.
