// A Benin warrior who fights beside Asoro after the war horn.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsAlly.generated.h"

class AWarriorKingsInvader;
class UProceduralMeshComponent;
class UStaticMeshComponent;
class UWarriorKingsAnimComponent;

UCLASS()
class LYRAGAME_API AWarriorKingsAlly : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsAlly();

	void BuildArmor();
	void SetWeapon(EWarriorKingsWeapon Weapon);
	void Rally();
	bool IsDefeated() const { return false; }

	virtual void Tick(float DeltaSeconds) override;

private:
	void BuildPiece(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, const FLinearColor& Color);
	AWarriorKingsInvader* FindTarget() const;
	void FireRifle(AWarriorKingsInvader* Target);
	void ReleaseArrow(AWarriorKingsInvader* Target);

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> Pieces;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> WarriorMesh;

	UPROPERTY()
	TObjectPtr<UWarriorKingsAnimComponent> WarriorAnim;

	FVector LastLocation = FVector::ZeroVector;

	float AttackCooldown = 0.0f;
	bool bRallied = false;
	bool bShotPending = false;
	EWarriorKingsWeapon Weapon = EWarriorKingsWeapon::Ada;
	TWeakObjectPtr<AWarriorKingsInvader> PendingTarget;
};
