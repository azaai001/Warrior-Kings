// Runtime blockout of Benin City for the invasion slice.

#pragma once

#include "CoreMinimal.h"
#include "WarriorKingsCity.generated.h"

class AActor;
class UMaterialInterface;
class UStaticMesh;
class UWorld;

UCLASS()
class LYRAGAME_API UWarriorKingsCity : public UObject
{
	GENERATED_BODY()

public:
	void Build(UWorld* InWorld, const FVector& InOrigin);

	FVector GetOrigin() const { return Origin; }
	FVector GetPlayerStart() const;
	FVector GetWarriorMaskLocation() const;
	FVector GetIdiaMaskLocation() const;
	FVector GetWaveOneSpawn(int32 Index) const;
	FVector GetWaveTwoSpawn(int32 Index) const;
	FVector GetCannonSpawn() const;

private:
	AActor* SpawnMesh(UStaticMesh* Mesh, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color, bool bCollision);
	void SpawnLabel(const FString& Text, const FVector& Location, const FColor& Color);
	void SpawnLighting();
	UMaterialInterface* GetBaseMaterial() const;

	UPROPERTY()
	TObjectPtr<UWorld> World;

	UPROPERTY()
	TArray<TObjectPtr<AActor>> SpawnedActors;

	FVector Origin = FVector::ZeroVector;
};
