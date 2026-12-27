// Builds the ada fighting blade and the eben ceremonial blade from simple shapes.

#pragma once

#include "CoreMinimal.h"

class AActor;
class USceneComponent;
class UStaticMeshComponent;

namespace WarriorKingsBlades
{
	UStaticMeshComponent* AddPiece(AActor* Owner, USceneComponent* Parent, const TCHAR* MeshPath, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color);
	void BuildAda(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces);
	void BuildEben(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces);
}
