// A mask Asoro can pick up during the defence.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsMaskPickup.generated.h"

class USphereComponent;
class UStaticMeshComponent;

UCLASS()
class LYRAGAME_API AWarriorKingsMaskPickup : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsMaskPickup();

	void Configure(EWarriorKingsMask InMask);
	EWarriorKingsMask GetMaskKind() const { return MaskKind; }
	bool IsAvailable() const { return bAvailable; }
	void Collect();

	virtual void Tick(float DeltaSeconds) override;

private:
	UPROPERTY(VisibleAnywhere)
	TObjectPtr<USphereComponent> TouchSphere;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> FaceMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> CrownMesh;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> IdiaPieces;

	EWarriorKingsMask MaskKind = EWarriorKingsMask::WarriorKings;
	bool bAvailable = true;
	float BobTime = 0.0f;
	FVector BaseLocation = FVector::ZeroVector;
};
