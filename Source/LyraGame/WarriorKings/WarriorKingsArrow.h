// A flying arrow loosed by a Benin bow.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsArrow.generated.h"

class UProceduralMeshComponent;

UCLASS()
class LYRAGAME_API AWarriorKingsArrow : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsArrow();

	void Launch(const FVector& Start, const FVector& Direction, float InDamage);

	virtual void Tick(float DeltaSeconds) override;

private:
	void BuildArrowMesh();

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> ArrowMesh;

	FVector Velocity = FVector::ZeroVector;
	float Damage = 22.0f;
	float LifeRemaining = 2.5f;
};
