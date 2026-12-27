// Warrior-Kings shared types for the Benin invasion slice.

#pragma once

#include "CoreMinimal.h"
#include "WarriorKingsTypes.generated.h"

UENUM()
enum class EWarriorKingsMask : uint8
{
	None,
	WarriorKings,
	Idia
};

UENUM()
enum class EWarriorKingsWeapon : uint8
{
	Ada,
	Rifle,
	Bow
};

UENUM()
enum class EWarriorKingsPhase : uint8
{
	Title,
	Briefing,
	Treaty,
	WaveOne,
	BetweenWaves,
	WaveTwo,
	Victory,
	Defeat
};
