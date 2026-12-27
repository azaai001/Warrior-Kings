// Loads the prepared warrior mesh and texture for Asoro and the allied warriors.

#pragma once

#include "CoreMinimal.h"

class AActor;
class UProceduralMeshComponent;
class USceneComponent;

namespace WarriorKingsWarriorMesh
{
	// Returns a textured warrior mesh, or null if the staged files cannot be loaded.
	UProceduralMeshComponent* Attach(AActor* Owner, USceneComponent* Parent, const FVector& RelativeLocation);
}
