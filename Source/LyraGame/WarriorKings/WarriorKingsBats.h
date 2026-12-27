// A cheap flock of bats over Benin City. Each bat follows its own path.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsBats.generated.h"

class UStaticMeshComponent;

USTRUCT()
struct FWarriorKingsBat
{
	GENERATED_BODY()

	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Body;

	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> LeftWing;

	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> RightWing;

	FVector Home = FVector::ZeroVector;
	float Radius = 800.0f;
	float Height = 900.0f;
	float Speed = 0.4f;
	float Phase = 0.0f;
	float BobSpeed = 1.1f;
	float Drift = 0.2f;
	float WingSpeed = 10.0f;
};

UCLASS()
class LYRAGAME_API AWarriorKingsBatFlock : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsBatFlock();

	void Build(const FVector& CityOrigin);
	virtual void Tick(float DeltaSeconds) override;

private:
	UStaticMeshComponent* MakePiece(UStaticMesh* Mesh, const FLinearColor& Color);

	UPROPERTY()
	TArray<FWarriorKingsBat> Bats;

	float FlockTime = 0.0f;
};
