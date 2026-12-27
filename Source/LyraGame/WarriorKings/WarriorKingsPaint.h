// Procedural impasto colours and stroke placement for the invasion slice.
// Strokes are generated from a hash, not from image files or tiled textures.

#pragma once

#include "CoreMinimal.h"

namespace WarriorKingsPaint
{
	float Hash01(int32 Seed);
	float HashRange(int32 Seed, float Min, float Max);

	FLinearColor SkyBand(float Height01, int32 Seed);
	FLinearColor GroundStroke(int32 Seed);
	FLinearColor HillBand(int32 Seed);
	FLinearColor LeafStroke(int32 Seed);
	FLinearColor MaskSwirl(int32 Seed, bool bIdia);
}
