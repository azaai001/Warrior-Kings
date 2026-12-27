// Loads a staged OBJ mesh at runtime so the packaged game can show the Blender models
// even when Unreal import has not produced a cooked asset.

#pragma once

#include "CoreMinimal.h"

class UMaterialInterface;
class UProceduralMeshComponent;

namespace WarriorKingsObjMesh
{
	bool AttachObj(AActor* Owner, USceneComponent* Parent, const FString& FileName, const FLinearColor& Color, float Scale, UProceduralMeshComponent*& OutMesh);
}
