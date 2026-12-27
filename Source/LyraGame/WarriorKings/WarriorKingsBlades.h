// Builds the ada fighting blade and the eben ceremonial blade from simple shapes.

#pragma once

#include "CoreMinimal.h"

class AActor;
class UProceduralMeshComponent;
class USceneComponent;
class UStaticMeshComponent;

namespace WarriorKingsBlades
{
	UStaticMeshComponent* AddPiece(AActor* Owner, USceneComponent* Parent, const TCHAR* MeshPath, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color);
	void BuildAda(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces);
	void BuildEben(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces);
	// Loads the modeled eben. Returns null if the staged files cannot be read.
	UProceduralMeshComponent* AttachEben(AActor* Owner, USceneComponent* Parent, const FVector& RelativeLocation, const FRotator& RelativeRotation, float Scale);
}
