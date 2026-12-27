// Builds a gold Idia mask from simple shapes. Not a copy of any museum object.

#pragma once

#include "CoreMinimal.h"

class AActor;
class USceneComponent;
class UStaticMeshComponent;

namespace WarriorKingsIdiaMask
{
	void Build(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces, float Scale);
	void SetVisible(const TArray<TObjectPtr<UStaticMeshComponent>>& Pieces, bool bVisible);
}
